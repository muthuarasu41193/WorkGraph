/**
 * The jobs filters: one shape for the URL, the page, saved alerts and the search_jobs SQL function.
 * Safe to import from the browser.
 */
import type { StoredPreferences } from "../preferences/normalize";

export const WORK_MODES = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" } as const;
export const JOB_TYPES = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
  temporary: "Temporary",
} as const;
export const LEVELS = { entry: "Entry", mid: "Mid", senior: "Senior", lead: "Lead", executive: "Director and above" } as const;
export const POSTED_WINDOWS = { "1": "Past 24 hours", "7": "Past week", "30": "Past month" } as const;
/** "Asks for at most this many years". */
export const YEARS_OPTIONS = [1, 3, 5, 8, 10] as const;
export const CURRENCIES = ["INR", "USD", "EUR", "GBP"] as const;
export const SORTS = { newest: "Newest", match: "Best match", salary: "Highest pay" } as const;

/** Country codes the database can recognise. Keep in step with job_places in the migration. */
export const COUNTRY_CODES = [
  "IN", "US", "GB", "DE", "CH", "NL", "FR", "CA", "AU", "IE", "ES", "IT", "PL", "PT", "AT", "BE", "SE", "DK", "NO",
  "FI", "CZ", "RO", "HR", "SG", "AE", "JP", "CN", "HK", "IL", "BR", "MX", "AR", "CO", "ZA", "PH", "ID", "MY", "NZ", "KR",
] as const;

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** The company match key the database stores: lower-case words, punctuation removed. */
export function companyKey(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function countryName(code: string): string {
  return regionNames.of(code) ?? code;
}

export type WorkMode = keyof typeof WORK_MODES;
export type JobType = keyof typeof JOB_TYPES;
export type Level = keyof typeof LEVELS;
export type Sort = keyof typeof SORTS;

export type JobFilters = {
  q: string;
  /** Free-text places. A job matches any one of them. */
  places: string[];
  countries: string[];
  modes: WorkMode[];
  types: JobType[];
  levels: Level[];
  /** Only postings that state they ask for this many years or fewer. */
  maxYears: (typeof YEARS_OPTIONS)[number] | null;
  /** Company match keys: lower-case, punctuation removed. */
  companies: string[];
  /** Company industries as Wikidata names them. */
  industries: string[];
  /** Only from older saved links. */
  sources: string[];
  /** Role names from saved preferences. A title matches any one of them. */
  titles: string[];
  posted: 1 | 7 | 30 | null;
  payStated: boolean;
  currency: (typeof CURRENCIES)[number] | null;
  salaryMin: number | null;
  direct: boolean;
  visa: boolean;
  hideOld: boolean;
  /** Signed-in only: leave out roles already in the application tracker. */
  hideApplied: boolean;
  sort: Sort;
  page: number;
};

export const EMPTY_FILTERS: JobFilters = {
  q: "",
  places: [],
  countries: [],
  modes: [],
  types: [],
  levels: [],
  maxYears: null,
  companies: [],
  industries: [],
  sources: [],
  titles: [],
  posted: null,
  payStated: false,
  currency: null,
  salaryMin: null,
  direct: false,
  visa: false,
  hideOld: false,
  hideApplied: false,
  sort: "newest",
  page: 1,
};

const MAX_ITEMS = 20;
export const MAX_PAGE = 400;
const MAX_TEXT = 200;

function list(params: URLSearchParams, key: string): string[] {
  return [...new Set((params.get(key) ?? "").split(",").map((item) => item.trim().slice(0, 80)).filter(Boolean))].slice(0, MAX_ITEMS);
}

/** Places repeat the parameter, so "San Francisco, CA" stays one place. */
function phrases(params: URLSearchParams, key: string): string[] {
  return [...new Set(params.getAll(key).map((item) => item.trim().slice(0, 80)).filter(Boolean))].slice(0, MAX_ITEMS);
}

/** Mirrors jobs_search_text in the migration, for queries that read search_tsv directly. */
export function searchText(value: string): string {
  return value
    .replace(/c\+\+/gi, " cplusplus ")
    .replace(/\bc#/gi, " csharp ")
    .replace(/(asp|^|[^\p{L}\p{N}])\.net\b/giu, "$1 dotnet ")
    .replace(/\bit\b/gi, " infotech ");
}

function known<T extends string>(values: string[], allowed: readonly T[]): T[] {
  return values.filter((value): value is T => (allowed as readonly string[]).includes(value));
}

function whole(value: string | null, min: number, max: number): number | null {
  if (!value || !/^\d{1,12}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

/** Older links wrote job types as "Full-time". */
const typeKey = (value: string) => value.toLowerCase().replace("-", "_");

export function parseFilters(params: URLSearchParams): JobFilters {
  const currency = known([(params.get("currency") ?? "").toUpperCase()], CURRENCIES)[0] ?? null;
  const posted = params.get("posted") ?? params.get("date");
  const place = phrases(params, "place");
  const mode = list(params, "mode");
  return {
    q: (params.get("q") ?? "").trim().slice(0, MAX_TEXT),
    places: place.length ? place : phrases(params, "loc"),
    countries: known(list(params, "country").map((code) => code.toUpperCase()), COUNTRY_CODES),
    modes: known(mode.length ? mode : list(params, "locMode"), Object.keys(WORK_MODES) as WorkMode[]),
    types: known(list(params, "type").map(typeKey), Object.keys(JOB_TYPES) as JobType[]),
    levels: known(list(params, "level"), Object.keys(LEVELS) as Level[]),
    maxYears: YEARS_OPTIONS.find((years) => String(years) === params.get("years")) ?? null,
    companies: [...new Set(list(params, "company").map(companyKey).filter(Boolean))],
    industries: phrases(params, "sector"),
    sources: list(params, "src").map((key) => key.toLowerCase()),
    titles: list(params, "role"),
    posted: posted === "1" || posted === "7" || posted === "30" ? (Number(posted) as 1 | 7 | 30) : null,
    payStated: params.get("pay") === "stated",
    currency,
    salaryMin: currency ? whole(params.get("min"), 1, 1_000_000_000) : null,
    direct: params.get("direct") === "1",
    visa: params.get("visa") === "1",
    hideOld: params.get("open") === "1" || params.get("hideClosed") === "1",
    hideApplied: params.get("applied") === "hide",
    sort: known([params.get("sort") ?? ""], Object.keys(SORTS) as Sort[])[0] ?? "newest",
    page: whole(params.get("page"), 1, MAX_PAGE) ?? 1,
  };
}

export function toQuery(filters: JobFilters): string {
  const params = new URLSearchParams();
  const set = (key: string, value: string | number | null) => {
    if (value !== null && value !== "") params.set(key, String(value));
  };
  set("q", filters.q);
  for (const place of filters.places) params.append("place", place);
  set("country", filters.countries.join(","));
  set("mode", filters.modes.join(","));
  set("type", filters.types.join(","));
  set("level", filters.levels.join(","));
  set("years", filters.maxYears);
  set("company", filters.companies.join(","));
  for (const industry of filters.industries) params.append("sector", industry);
  set("src", filters.sources.join(","));
  set("role", filters.titles.join(","));
  set("posted", filters.posted);
  if (filters.payStated) set("pay", "stated");
  set("currency", filters.currency);
  set("min", filters.salaryMin);
  if (filters.direct) set("direct", 1);
  if (filters.visa) set("visa", 1);
  if (filters.hideOld) set("open", 1);
  if (filters.hideApplied) set("applied", "hide");
  if (filters.sort !== "newest") set("sort", filters.sort);
  if (filters.page > 1) set("page", filters.page);
  return params.toString();
}

export function toRpcPayload(
  filters: JobFilters,
  options: { pageSize: number; skills?: string[]; excludeUrls?: string[] },
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const add = (key: string, value: unknown) => {
    if (value === null || value === false || value === "" || value === undefined) return;
    if (Array.isArray(value) && value.length === 0) return;
    out[key] = value;
  };
  add("q", filters.q);
  add("places", filters.places);
  add("countries", filters.countries);
  add("modes", filters.modes);
  add("types", filters.types);
  add("levels", filters.levels);
  add("max_years", filters.maxYears);
  add("companies", filters.companies);
  add("industries", filters.industries);
  add("sources", filters.sources);
  add("titles", filters.titles);
  add("posted", filters.posted);
  add("pay_stated", filters.payStated);
  add("currency", filters.currency);
  add("salary_min", filters.salaryMin);
  add("direct", filters.direct);
  add("visa", filters.visa);
  add("hide_old", filters.hideOld);
  add("exclude_urls", options.excludeUrls);
  const bySkills = filters.sort === "match" && (options.skills?.length ?? 0) > 0;
  out.sort = bySkills ? "skills" : filters.sort === "salary" ? "salary" : "newest";
  if (bySkills) out.skills = options.skills;
  out.limit = options.pageSize;
  out.offset = (filters.page - 1) * options.pageSize;
  return out;
}

export const yearsLabel = (years: number) => `Asks for up to ${years} ${years === 1 ? "year" : "years"}`;

export type Chip = { id: string; label: string; without: JobFilters };

type ListKey = "places" | "countries" | "modes" | "types" | "levels" | "companies" | "industries" | "sources" | "titles";

export function activeChips(filters: JobFilters, companyNames: Record<string, string> = {}): Chip[] {
  const chips: Chip[] = [];
  const add = (id: string, label: string, change: Partial<JobFilters>) =>
    chips.push({ id, label, without: { ...filters, ...change, page: 1 } });
  const each = (key: ListKey, label: (value: string) => string) => {
    const values = filters[key] as string[];
    for (const value of values) add(`${key}:${value}`, label(value), { [key]: values.filter((item) => item !== value) });
  };
  if (filters.q) add("q", `“${filters.q}”`, { q: "" });
  each("titles", (value) => value);
  each("places", (value) => value);
  each("countries", countryName);
  each("modes", (value) => WORK_MODES[value as WorkMode]);
  each("types", (value) => JOB_TYPES[value as JobType]);
  each("levels", (value) => LEVELS[value as Level]);
  if (filters.maxYears) add("years", yearsLabel(filters.maxYears), { maxYears: null });
  each("companies", (value) => companyNames[value] ?? value);
  each("industries", (value) => value);
  each("sources", (value) => value);
  if (filters.posted) add("posted", POSTED_WINDOWS[String(filters.posted) as keyof typeof POSTED_WINDOWS], { posted: null });
  if (filters.currency) {
    const label = filters.salaryMin
      ? `${filters.currency} ${filters.salaryMin.toLocaleString("en-US")}+ a year`
      : `Paid in ${filters.currency}`;
    add("currency", label, { currency: null, salaryMin: null });
  }
  if (filters.payStated) add("pay", "Pay stated", { payStated: false });
  if (filters.direct) add("direct", "Direct from employer", { direct: false });
  if (filters.visa) add("visa", "Mentions visa sponsorship", { visa: false });
  if (filters.hideOld) add("open", "Hiding posts over 30 days old", { hideOld: false });
  if (filters.hideApplied) add("applied", "Hiding jobs you applied to", { hideApplied: false });
  return chips;
}

export function hasFilters(filters: JobFilters): boolean {
  return activeChips(filters).length > 0;
}

const COUNTRY_BY_NAME = new Map<string, string>([
  ...COUNTRY_CODES.map((code) => [countryName(code).toLowerCase(), code] as const),
  ["usa", "US"],
  ["uk", "GB"],
  ["uae", "AE"],
]);

/**
 * Saved preferences become ordinary filters the person can see and remove. Job type, level and
 * pay are left out: most postings do not state them, and filtering would hide those postings.
 */
export function filtersFromPreferences(prefs: StoredPreferences): JobFilters {
  const places = prefs.preferredLocations ?? [];
  const codes = places.map((place) => COUNTRY_BY_NAME.get(place.trim().toLowerCase()));
  const allCountries = places.length > 0 && codes.every(Boolean);
  const mode = prefs.locationMode;
  return {
    ...EMPTY_FILTERS,
    titles: (prefs.targetRoles ?? []).slice(0, MAX_ITEMS),
    countries: allCountries ? (codes as string[]) : [],
    places: allCountries ? [] : places.slice(0, MAX_ITEMS),
    modes: mode && mode !== "any" ? [mode as WorkMode] : [],
  };
}
