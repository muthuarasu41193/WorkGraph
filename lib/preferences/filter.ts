/**
 * Which jobs a person's saved preferences keep. Filtering only: nothing here changes a score.
 * A posting that does not state pay is not removed for that reason. One that states no job
 * type is kept only when full-time work is wanted, because most postings are full-time.
 */
import type { JobRow } from "../job-dashboard";
import { JOB_TYPE_TITLE_HINTS } from "../job-listing-filters";
import { titleFamilyOf } from "../job-match";
import { parseStatedSalary, statedSalaryFilterMeta } from "../salary-parse";
import type { StoredPreferences } from "./normalize";

const LOCATION_ALIASES: readonly (readonly string[])[] = [
  ["bangalore", "bengaluru"],
  ["gurgaon", "gurugram"],
  ["bombay", "mumbai"],
  ["madras", "chennai"],
  ["calcutta", "kolkata"],
];

/** Many Indian postings name only the city. */
const INDIA_PLACES = [
  "india",
  "bengaluru",
  "bangalore",
  "hyderabad",
  "pune",
  "mumbai",
  "delhi",
  "gurgaon",
  "gurugram",
  "noida",
  "chennai",
  "kolkata",
  "ahmedabad",
] as const;

const REMOTE_SOURCES = new Set(["remoteok", "remotejobs", "jobicy", "arbeitnow"]);
const REMOTE_RE = /\bremote\b|work from home|\bwfh\b/i;
const HYBRID_RE = /\bhybrid\b/i;
const DEFAULT_JOB_TYPE = "Full-time";
/** The pay parser reads every figure as yearly, so a posting that says otherwise is not compared. */
const NON_YEARLY_PAY_RE = /\b(?:per|a|each)\s+(?:month|week|day)\b|\/\s*(?:mo|month|wk|week|day)\b|\b(?:monthly|weekly|daily)\b/i;

const LEVEL_DROPS: Record<string, RegExp> = {
  "Entry (0-2yr)": /\b(senior|sr|staff|principal|lead|director|head|vp|vice president|chief)\b/i,
  "Mid (2-5yr)": /\b(intern|principal|director|head|vp|vice president|chief)\b/i,
  "Senior (5-8yr)": /\b(intern|junior|jr|vp|vice president|chief)\b/i,
  "Lead (8-12yr)": /\b(intern|junior|jr|entry)\b/i,
};
const EXECUTIVE_RE = /\b(director|head|vp|vice president|chief)\b/i;

export function locationTerms(location: string): string[] {
  const term = location.trim().toLowerCase();
  if (!term) return [];
  if (term === "india") return [...INDIA_PLACES];
  const group = LOCATION_ALIASES.find((names) => names.includes(term));
  return group ? [...group] : [term];
}

function hasWords(text: string, words: string): boolean {
  const escaped = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(text);
}

function matchesRole(title: string, role: string): boolean {
  const words = role.toLowerCase().split(/[^a-z0-9+#]+/).filter(Boolean);
  if (words.length > 0 && words.every((word) => hasWords(title, word))) return true;
  const family = titleFamilyOf(role);
  return family !== null && titleFamilyOf(title) === family;
}

function isRemote(row: JobRow): boolean {
  return REMOTE_SOURCES.has(row.source) || REMOTE_RE.test(`${row.location} ${row.title}`);
}

function matchesLocations(row: JobRow, prefs: StoredPreferences): boolean {
  const wanted = prefs.preferredLocations ?? [];
  if (wanted.length === 0) return true;
  if (wanted.some((place) => locationTerms(place).some((term) => hasWords(row.location, term)))) return true;
  const mode = prefs.locationMode;
  return isRemote(row) && mode !== "hybrid" && mode !== "onsite";
}

function matchesMode(row: JobRow, mode: StoredPreferences["locationMode"]): boolean {
  if (!mode || mode === "any") return true;
  const hybrid = HYBRID_RE.test(`${row.location} ${row.title}`);
  if (mode === "hybrid") return hybrid;
  if (mode === "remote") return !hybrid && isRemote(row);
  const location = row.location.trim();
  return Boolean(location) && location !== "Location TBD" && !hybrid && !isRemote(row);
}

function matchesJobType(title: string, wanted: readonly string[]): boolean {
  if (wanted.length === 0) return true;
  const stated = Object.entries(JOB_TYPE_TITLE_HINTS)
    .filter(([, hint]) => hint.test(title))
    .map(([type]) => type);
  if (stated.length === 0) return wanted.includes(DEFAULT_JOB_TYPE);
  return stated.some((type) => wanted.includes(type));
}

function matchesLevel(title: string, level: StoredPreferences["experienceLevel"]): boolean {
  if (!level || level === "any") return true;
  if (level === "Executive (12yr+)") return EXECUTIVE_RE.test(title);
  return !LEVEL_DROPS[level]?.test(title);
}

/** Removes a job only when it states pay in the same currency and period, below the minimum. */
function matchesPay(description: string, prefs: StoredPreferences): boolean {
  if (!prefs.salaryMin || !prefs.currency) return true;
  if (NON_YEARLY_PAY_RE.test(description)) return true;
  const stated = statedSalaryFilterMeta(parseStatedSalary(description));
  if (!stated || stated.currency !== prefs.currency || stated.period !== (prefs.salaryPeriod ?? "year")) return true;
  return stated.maxK >= prefs.salaryMin;
}

export function jobMatchesPreferences(row: JobRow, prefs: StoredPreferences): boolean {
  const title = row.title ?? "";
  const roles = prefs.targetRoles ?? [];
  if (roles.length > 0 && !roles.some((role) => matchesRole(title, role))) return false;
  return (
    matchesLocations(row, prefs) &&
    matchesMode(row, prefs.locationMode) &&
    matchesJobType(title, prefs.jobTypes ?? []) &&
    matchesLevel(title, prefs.experienceLevel) &&
    matchesPay(row.description ?? "", prefs)
  );
}
