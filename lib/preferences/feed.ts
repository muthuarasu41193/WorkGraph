/** The `/jobs` list for someone with saved preferences: filter, then rank. */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { JobRow, RecommendedJobCard } from "../job-dashboard";
import { rankJobRows, type ProfileMatchInput } from "../job-match";
import { hasActiveCatalogFilters, mapJobRowToCard, type JobsCatalogFilters } from "../jobs-catalog";
import { loadPreferenceCandidates } from "./candidates";
import { jobMatchesPreferences } from "./filter";
import { hasActivePreferences, type StoredPreferences } from "./normalize";

type PreferenceSort = "match" | "newest";

/** A search or filter the person just chose wins over what they saved earlier. */
export function shouldApplyPreferences(input: {
  prefs: StoredPreferences | null;
  params: URLSearchParams;
  filters?: JobsCatalogFilters;
}): boolean {
  if (input.params.get("prefs") === "off") return false;
  if (hasActiveCatalogFilters(input.filters)) return false;
  return hasActivePreferences(input.prefs);
}

/** `rows` arrive newest first. Ranking reorders them and removes nothing. */
export function rankPreferenceRows(
  rows: JobRow[],
  prefs: StoredPreferences,
  profile: ProfileMatchInput,
  sort: PreferenceSort,
): JobRow[] {
  const kept = rows.filter((row) => jobMatchesPreferences(row, prefs));
  return sort === "match" ? rankJobRows(kept, profile, { minScore: Number.NEGATIVE_INFINITY }) : kept;
}

export async function loadPreferenceFeedPage(
  supabase: SupabaseClient,
  options: {
    prefs: StoredPreferences;
    profile: ProfileMatchInput;
    sort: PreferenceSort;
    page: number;
    pageSize: number;
  },
): Promise<{ jobs: RecommendedJobCard[] | null; total: number; hasMore: boolean }> {
  const { prefs, profile, sort, page, pageSize } = options;
  const candidates = await loadPreferenceCandidates(supabase, prefs);
  if (candidates === null) return { jobs: null, total: 0, hasMore: false };
  const ranked = rankPreferenceRows(candidates, prefs, profile, sort);
  const offset = (Math.max(1, page) - 1) * pageSize;
  const slice = ranked.slice(offset, offset + pageSize);
  return {
    jobs: slice.map((row) => mapJobRowToCard(row, profile.skills, profile)),
    total: ranked.length,
    hasMore: offset + slice.length < ranked.length,
  };
}
