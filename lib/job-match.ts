/**
 * Profile ↔ job relevance scoring for ranked listings and match labels.
 */

import type { JobRow } from "./job-dashboard";
import { isJobStale, postedAgeDays } from "./job-staleness";

export type ProfileMatchInput = {
  skills: string[];
  headline?: string | null;
  summary?: string | null;
};

export const SKILL_ALIASES: Record<string, string[]> = {
  javascript: ["javascript", "js", "ecmascript", "node.js", "nodejs", "node"],
  typescript: ["typescript", "ts"],
  react: ["react", "reactjs", "react.js", "react native", "react-native"],
  vue: ["vue", "vuejs", "vue.js", "nuxt"],
  angular: ["angular"],
  python: ["python", "django", "flask", "fastapi"],
  java: ["java", "spring", "spring boot", "kotlin"],
  "c#": ["c#", "csharp", ".net", "dotnet"],
  "c++": ["c++", "cpp"],
  go: ["golang", "go lang"],
  rust: ["rust"],
  ruby: ["ruby", "rails"],
  php: ["php", "laravel"],
  sql: ["sql", "postgres", "postgresql", "mysql", "bigquery", "snowflake"],
  aws: ["aws", "amazon web services", "ec2", "s3", "lambda"],
  azure: ["azure"],
  gcp: ["gcp", "google cloud"],
  kubernetes: ["kubernetes", "k8s"],
  docker: ["docker", "container"],
  terraform: ["terraform"],
  graphql: ["graphql"],
  redis: ["redis"],
  mongodb: ["mongodb", "mongo"],
  machine: ["machine learning", "ml engineer", "ml "],
  data: ["data engineer", "data scientist", "data science", "analytics"],
  devops: ["devops", "sre", "site reliability"],
  agile: ["agile", "scrum"],
  figma: ["figma"],
  salesforce: ["salesforce"],
};

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

export function skillVariants(skill: string): string[] {
  const base = normalizeWhitespace(skill);
  if (!base) return [];
  const alias = SKILL_ALIASES[base];
  const variants = new Set<string>([base, ...(alias ?? [])]);
  if (base.includes(".")) variants.add(base.replace(/\./g, ""));
  if (base.includes(" ")) {
    variants.add(base.replace(/\s+/g, ""));
    variants.add(base.replace(/\s+/g, "-"));
  }
  return [...variants].filter((v) => v.length >= 2);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const termPatterns = new Map<string, RegExp>();

/**
 * "word" (skills): the whole word, or its plural. "rust" does not match "trust",
 * "excel" does not match "excellent", "container" matches "containers".
 * "stem" (title families, seniority): the start of a word, so "recruit" matches
 * "recruiting". Terms of 3 characters or fewer are always whole words.
 * A boundary is only checked on a side where the term has a letter or digit,
 * so ".net", "c#" and "ml " keep matching.
 */
function termPattern(term: string, mode: "word" | "stem"): RegExp {
  const key = `${mode}:${term}`;
  const cached = termPatterns.get(key);
  if (cached) return cached;
  const wholeWord = mode === "word" || term.length <= 3;
  const alnum = /[a-z0-9]/i;
  const left = alnum.test(term[0]) ? "(?<![a-z0-9])" : "";
  const endsAlnum = alnum.test(term[term.length - 1]);
  const right = wholeWord && endsAlnum ? `${mode === "word" ? "(?:e?s)?" : ""}(?![a-z0-9])` : "";
  const re = new RegExp(`${left}${escapeRegExp(term)}${right}`, "i");
  termPatterns.set(key, re);
  return re;
}

function textIncludesTerm(haystack: string, term: string, mode: "word" | "stem" = "word"): boolean {
  if (!term || !haystack) return false;
  return termPattern(term, mode).test(haystack);
}

export const PROFILE_MATCH_MIN_PERCENT = 40;

const TITLE_FAMILIES: { id: string; terms: string[] }[] = [
  { id: "recruiting", terms: ["recruit", "talent acquisition", "talent", "sourcer", "sourcing", "talent partner", "staffing"] },
  { id: "engineering", terms: ["engineer", "developer", "sre", "devops"] },
  { id: "design", terms: ["designer"] },
  { id: "product", terms: ["product manager", "product owner"] },
  { id: "data", terms: ["data scientist", "data analyst", "data engineer"] },
  { id: "sales", terms: ["account executive", "sales"] },
  { id: "marketing", terms: ["marketing"] },
  { id: "people", terms: ["human resources", "people partner", "people operations"] },
];

const SENIORITY_TOKENS = ["junior", "senior", "staff", "principal", "lead", "chief", "director", "vp", "head"];

export type JobMatchSubScores = {
  skillOverlap: number;
  titleFamily: number;
  seniority: number;
  freshness: number;
};

export type JobMatchScore = {
  /** Rank key. Skill overlap and title family dominate; stale jobs are pushed down. */
  score: number;
  matchedSkills: string[];
  matchPercent: number;
  subScores: JobMatchSubScores;
  /**
   * Skills the posting names that the profile does not show.
   * scoreJobRow does not set this. Rank and matchPercent ignore it.
   */
  missingSkills?: string[];
};

function bestTitleFamily(text: string): string | null {
  let best: { id: string; hits: number } | null = null;
  for (const family of TITLE_FAMILIES) {
    const hits = family.terms.filter((term) => textIncludesTerm(text, term, "stem")).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { id: family.id, hits };
  }
  return best?.id ?? null;
}

/** The title family ranking already uses, or null. Read-only view for inventory counts. */
export function titleFamilyOf(title: string): string | null {
  return bestTitleFamily(normalizeWhitespace(title));
}

function seniorityTokens(text: string): Set<string> {
  const found = new Set<string>();
  for (const token of SENIORITY_TOKENS) {
    if (textIncludesTerm(text, token, "stem")) found.add(token);
  }
  return found;
}

export function scoreJobRow(row: JobRow, profile: ProfileMatchInput, now = Date.now()): JobMatchScore {
  const skills = profile.skills.map((s) => s.trim()).filter(Boolean);
  const titleHay = normalizeWhitespace(row.title ?? "");
  const descHay = normalizeWhitespace(row.description ?? "");
  const hay = `${titleHay} ${descHay}`.trim();

  const matchedSkills: string[] = [];
  let skillOverlap = 0;

  for (const skill of skills) {
    const variants = skillVariants(skill);
    let best = 0;
    for (const variant of variants) {
      if (textIncludesTerm(titleHay, variant)) best = Math.max(best, 24);
      else if (textIncludesTerm(hay, variant)) best = Math.max(best, 10);
    }
    if (best > 0) {
      skillOverlap += best;
      matchedSkills.push(skill);
    }
  }
  skillOverlap = Math.min(70, skillOverlap);

  const profileFamilyText = normalizeWhitespace([profile.headline, ...skills].filter(Boolean).join(" "));
  const profileFamily = bestTitleFamily(profileFamilyText);
  const jobFamily = bestTitleFamily(titleHay);
  const titleFamily = profileFamily && jobFamily && profileFamily === jobFamily ? 22 : 0;

  const profileSeniority = seniorityTokens(profileFamilyText);
  const jobSeniority = seniorityTokens(titleHay);
  let seniority = 0;
  for (const token of profileSeniority) {
    if (jobSeniority.has(token)) seniority = 4;
  }

  const ageDays = postedAgeDays(row.posted_at, now);
  const stale = isJobStale(row.posted_at, now);
  let freshness = 0;
  if (ageDays !== null) {
    if (stale) freshness = -40;
    else if (ageDays <= 7) freshness = 4;
    else freshness = 2;
  }

  const matchPercent = Math.max(
    0,
    Math.min(98, Math.round(skillOverlap + titleFamily + seniority - (stale ? 5 : 0))),
  );
  const score = skillOverlap * 2 + titleFamily + seniority + freshness;

  return {
    score,
    matchedSkills,
    matchPercent,
    subScores: { skillOverlap, titleFamily, seniority, freshness },
  };
}

export function rankJobRows(
  rows: JobRow[],
  profile: ProfileMatchInput,
  options?: { limit?: number; minScore?: number }
): JobRow[] {
  const limit = options?.limit ?? rows.length;
  const hasSkills = profile.skills.some((s) => s.trim().length > 0);
  const minScore = options?.minScore ?? (hasSkills ? 8 : 0);

  const scored = rows
    .map((row) => ({ row, ...scoreJobRow(row, profile) }))
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score || (b.row.posted_at ?? "").localeCompare(a.row.posted_at ?? ""));

  return scored.slice(0, limit).map((item) => item.row);
}

/** Score a job card already mapped for the UI (re-score with full profile context). */
export function scoreJobCard(
  job: { title: string; description: string; postedAtIso?: string | null },
  profile: ProfileMatchInput,
  now = Date.now(),
): JobMatchScore {
  return scoreJobRow(
    {
      id: 0,
      external_id: "",
      title: job.title,
      company: "",
      location: "",
      description: job.description,
      apply_url: "",
      posted_at: job.postedAtIso ?? null,
      source: "",
      kind: null,
      classification: null,
      is_community: false,
    },
    profile,
    now,
  );
}

export function buildMatchLabelFromScore(
  row: JobRow,
  score: JobMatchScore,
  skills: string[]
): string {
  if (score.matchedSkills.length > 0) {
    const shown = score.matchedSkills.slice(0, 4);
    return `${score.matchPercent}% match · ${shown.join(", ")}${score.matchedSkills.length > 4 ? "…" : ""}`;
  }
  if (skills.length > 0) {
    return `Lower overlap · ${row.company} · ${row.source}`;
  }
  return `${row.company} · via ${row.source}`;
}
