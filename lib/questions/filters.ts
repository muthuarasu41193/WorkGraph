/** Filtering of the public question list. Pure and client-safe. */
import {
  DIFFICULTIES,
  DRIVE_TYPES,
  EXPERIENCE_LEVELS,
  LABELS,
  ROUNDS,
  type Difficulty,
  type DriveType,
  type ExperienceLevel,
  type QuestionLabel,
  type QuestionSummary,
  type Round,
} from "./taxonomy";

export const RECENCY_DAYS = [30, 90, 365] as const;
export const PAGE_SIZE = 30;
/** Shown until a round is chosen: aptitude, managerial and HR stay out of the way. */
export const TECHNICAL_ROUNDS: readonly Round[] = ["coding", "technical", "system_design"];

export type QuestionFilters = {
  company?: string;
  role?: string;
  /** Unset means the technical rounds; "all" means every round. */
  round?: Round | "all";
  topic?: string;
  difficulty?: Difficulty;
  experience?: Exclude<ExperienceLevel, "any">;
  drive?: Exclude<DriveType, "any">;
  location?: string;
  /** Only questions a candidate reported within this many days. */
  recency?: (typeof RECENCY_DAYS)[number];
  label?: QuestionLabel;
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

function one(params: Params, key: string): string | undefined {
  const raw = params[key];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 80);
  return value || undefined;
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return allowed.find((item) => item === value);
}

/** URL parameters are user input: unknown values are dropped. */
export function parseFilters(params: Params): QuestionFilters {
  const recency = Number(one(params, "recency"));
  const page = Number(one(params, "page"));
  return {
    company: one(params, "company"),
    role: one(params, "role"),
    round: oneOf<Round | "all">(one(params, "round"), [...ROUNDS, "all"]),
    topic: one(params, "topic"),
    difficulty: oneOf(one(params, "difficulty"), DIFFICULTIES),
    experience: oneOf(one(params, "experience"), EXPERIENCE_LEVELS.filter((v) => v !== "any")) as QuestionFilters["experience"],
    drive: oneOf(one(params, "drive"), DRIVE_TYPES.filter((v) => v !== "any")) as QuestionFilters["drive"],
    location: one(params, "location"),
    recency: RECENCY_DAYS.find((days) => days === recency),
    label: oneOf(one(params, "label"), LABELS),
    page: Number.isInteger(page) && page > 1 ? Math.min(page, 1000) : 1,
  };
}

export function filterQuestions(
  questions: readonly QuestionSummary[],
  filters: QuestionFilters,
  now = new Date(),
): QuestionSummary[] {
  const since = filters.recency
    ? new Date(now.getTime() - filters.recency * 86_400_000).toISOString().slice(0, 10)
    : null;
  return questions.filter(
    (q) =>
      (!filters.company || q.companySlug === filters.company) &&
      (!filters.role || q.role === filters.role) &&
      (filters.round === "all" || (filters.round ? q.round === filters.round : TECHNICAL_ROUNDS.includes(q.round))) &&
      (!filters.topic || q.topic === filters.topic) &&
      (!filters.difficulty || q.difficulty === filters.difficulty) &&
      (!filters.experience || q.experienceLevel === "any" || q.experienceLevel === filters.experience) &&
      (!filters.drive || q.driveType === "any" || q.driveType === filters.drive) &&
      (!filters.location || q.location === filters.location) &&
      (!since || (q.label === "reported" && q.lastReportedOn !== null && q.lastReportedOn >= since)) &&
      (!filters.label || q.label === filters.label),
  );
}

function distinct(values: (string | null)[]): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b));
}

/** The choices that exist in the data, so a filter never offers an empty value. */
export function filterOptions(questions: readonly QuestionSummary[]) {
  return {
    roles: distinct(questions.map((q) => q.role)),
    topics: distinct(questions.map((q) => q.topic)),
    locations: distinct(questions.map((q) => q.location)),
    hasReported: questions.some((q) => q.label === "reported"),
    hasCampusChoice: questions.some((q) => q.driveType !== "any"),
    hasExperienceChoice: questions.some((q) => q.experienceLevel !== "any"),
  };
}

export function paginate<T>(items: readonly T[], page: number): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  return { items: items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), page: current, pages };
}

/** The query string for the current filters with one value replaced. */
export function filterQuery(filters: QuestionFilters, change: Partial<QuestionFilters>): string {
  const next = { ...filters, ...change };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || (key === "page" && value === 1)) continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}
