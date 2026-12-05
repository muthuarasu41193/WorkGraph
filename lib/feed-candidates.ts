/**
 * Picks which listings are worth ranking for a profile when the catalogue is too
 * big to load whole. Ranking itself stays in lib/job-match.ts.
 *
 * Client-safe: used by the browser fallback path through lib/jobs-catalog.ts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { profileMatchTerms, type ProfileMatchInput } from "./job-match";
import { STALE_AFTER_DAYS } from "./job-staleness";

const MAX_TERM_CHARS = 40;
/** Skills combined in description filters; 6 skills is 20 three-way combinations. */
const MAX_COMBINED_SKILLS = 6;
const MAX_TITLE_SKILLS = 20;

export type CandidateTier = {
  name: string;
  /** Regex the title must match. */
  title?: string;
  /** PostgREST `or` expression over the description. */
  description?: string;
  limit: number;
};

/**
 * A regex that Postgres (`~*`) and JavaScript read the same way. Profile text is
 * untrusted, so it holds no backslash or double quote and cannot end the quoting
 * of a PostgREST filter.
 */
export function termPattern(terms: string[]): string | null {
  const parts = new Set<string>();
  for (const raw of terms) {
    const term = raw.toLowerCase().replace(/["\\[\]^]/g, "").trim();
    if (!term || term.length > MAX_TERM_CHARS) continue;
    const literal = term.replace(/[.*+?(){}|$]/g, "[$&]");
    // Short terms match whole words only, as scoring does.
    parts.add(term.length <= 3 ? `(^|[^a-z0-9_])${literal}($|[^a-z0-9_])` : literal);
  }
  return parts.size > 0 ? [...parts].join("|") : null;
}

function combinations<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) => combinations(items.slice(i + 1), size - 1).map((rest) => [item, ...rest]));
}

/** Descriptions that name at least `size` of the skills. */
function namesAtLeast(skillPatterns: string[], size: number): string {
  return combinations(skillPatterns, size)
    .map((combo) => {
      const conditions = combo.map((pattern) => `description.imatch."${pattern}"`);
      return conditions.length === 1 ? conditions[0] : `and(${conditions.join(",")})`;
    })
    .join(",");
}

export function buildCandidateTiers(profile: ProfileMatchInput): CandidateTier[] {
  const terms = profileMatchTerms(profile);
  const skills = terms.skills
    .map(termPattern)
    .filter((pattern): pattern is string => pattern !== null)
    .slice(0, MAX_COMBINED_SKILLS);
  const skillTitle = termPattern(terms.skills.slice(0, MAX_TITLE_SKILLS).flat());
  const familyTitle = termPattern([...terms.family, profile.headline ?? ""]);

  const tiers: CandidateTier[] = [];
  if (skillTitle) tiers.push({ name: "skill-title", title: skillTitle, limit: 200 });
  if (familyTitle && skills.length >= 3) {
    tiers.push({ name: "family-3", title: familyTitle, description: namesAtLeast(skills, 3), limit: 300 });
  }
  if (familyTitle && skills.length >= 2) {
    tiers.push({ name: "family-2", title: familyTitle, description: namesAtLeast(skills, 2), limit: 300 });
  }
  if (familyTitle) tiers.push({ name: "family", title: familyTitle, limit: 200 });
  if (skills.length > 0) {
    tiers.push({ name: "skills", description: namesAtLeast(skills, Math.min(2, skills.length)), limit: 200 });
  }
  tiers.push({ name: "newest", limit: 100 });
  return tiers;
}

/**
 * Ids of live listings worth ranking, or null if any query failed. A partial
 * answer would silently thin the feed, so the caller falls back instead.
 */
export async function selectCandidateIds(
  client: SupabaseClient,
  profile: ProfileMatchInput,
  now = Date.now(),
): Promise<number[] | null> {
  const cutoff = new Date(now - STALE_AFTER_DAYS * 86_400_000).toISOString();

  const results = await Promise.all(
    buildCandidateTiers(profile).map(async (tier) => {
      let query = client
        .from("jobs")
        .select("id")
        .eq("is_community", false)
        .or(`posted_at.is.null,posted_at.gte."${cutoff}"`);
      if (tier.title) query = query.filter("title", "imatch", tier.title);
      if (tier.description) query = query.or(tier.description);
      const { data, error } = await query.order("posted_at", { ascending: false }).limit(tier.limit);
      // The message can echo the filter, which holds profile text: log the code only.
      if (error) console.warn("[feed-candidates] selection failed:", tier.name, error.code);
      return error ? null : ((data ?? []) as Array<{ id: number }>);
    }),
  );

  if (results.some((rows) => rows === null)) return null;
  return [...new Set(results.flatMap((rows) => rows!.map((row) => row.id)))];
}
