/**
 * What a guide needs before it is published, and the facts a buyer sees beside
 * it. Pure, so the sell form and the server apply the same rules.
 */
import type { VaultRound } from "@/lib/vault";

import type { GuideType } from "./price-bands";
import { freeSummaryProblem, roundsGaps } from "./studio";

export const INTERVIEW_MODES = ["online", "in_person", "both"] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];
export const INTERVIEW_MODE_LABELS: Record<InterviewMode, string> = {
  online: "Online",
  in_person: "In person",
  both: "Online and in person",
};

export const APPLIED_VIA = ["job_site", "referral", "campus", "recruiter", "other"] as const;
export type AppliedVia = (typeof APPLIED_VIA)[number];
export const APPLIED_VIA_LABELS: Record<AppliedVia, string> = {
  job_site: "Job site",
  referral: "Referral",
  campus: "Campus",
  recruiter: "Recruiter",
  other: "Other",
};

export const CITY_MAX = 60;
export const EXPERIENCE_YEARS_MAX = 50;
export const PROCESS_WEEKS_MAX = 104;

export type GuideFacts = {
  experienceYears: number | null;
  interviewMode: InterviewMode | null;
  city: string;
  appliedVia: AppliedVia | null;
  processWeeks: number | null;
};

export const EMPTY_FACTS: GuideFacts = {
  experienceYears: null,
  interviewMode: null,
  city: "",
  appliedVia: null,
  processWeeks: null,
};

export function isInterviewMode(value: unknown): value is InterviewMode {
  return (INTERVIEW_MODES as readonly unknown[]).includes(value);
}

export function isAppliedVia(value: unknown): value is AppliedVia {
  return (APPLIED_VIA as readonly unknown[]).includes(value);
}

function wholeUpTo(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
}

export function isExperienceYears(value: unknown): value is number {
  return wholeUpTo(value, EXPERIENCE_YEARS_MAX);
}

export function isProcessWeeks(value: unknown): value is number {
  return wholeUpTo(value, PROCESS_WEEKS_MAX);
}

// A city is a few words of letters, so anything else is refused rather than hunted for.
const CITY_CHARACTERS = /^[\p{L}\p{M}\s.,'’()-]*$/u;
/** Characters that show as nothing, and so can split an address apart unseen. */
const CITY_HIDDEN = /\p{Default_Ignorable_Code_Point}/u;
/** "St.Louis" is a place, so these prefixes are set aside before looking for addresses. */
const CITY_ABBREVIATION = /\b(St|Mt|Ft|Dr)\.(?=\p{Lu})/gu;
/** "mysite.in", "t.me", "mysite .com" and "at yahoo com" all read as addresses. */
const CITY_DOMAIN = /[\p{L}\p{M}]\.\p{L}{2,}|[\p{L}\p{M}]\s*\.\s*(com|in|me|io|co|ly|net|org)\b|\bat\s+\p{L}+\s+com\b/iu;
const CITY_CONTACT =
  /\bdot\s*(com|in|me|io|co|net|org)\b|\b(whats\s*app|telegram|instagram|linkedin|gmail|yahoo|hotmail|outlook|e-?mail|call|dm)\b/i;
/** Four or more number words in a row spell out a phone number. */
const CITY_SPELT_NUMBER = /(\b(zero|one|two|three|four|five|six|seven|eight|nine)\b\W*){4}/i;

/** Null for a blank city: whether one is required is decided at publish. */
export function cityProblem(city: string): string | null {
  const value = city.trim();
  if (value.length > CITY_MAX) return `Keep the city under ${CITY_MAX} characters.`;
  const unsafe =
    !CITY_CHARACTERS.test(value) ||
    CITY_HIDDEN.test(value) ||
    CITY_DOMAIN.test(value.replace(CITY_ABBREVIATION, "$1 ")) ||
    CITY_CONTACT.test(value) ||
    CITY_SPELT_NUMBER.test(value);
  if (unsafe) {
    return "Write only the city name, or Remote. No numbers, links or contact details.";
  }
  return null;
}

/** A seller can write these columns directly, so only values that pass are shown. */
export function publicFacts(row: Record<string, unknown>): GuideFacts {
  const city = typeof row.city === "string" && !cityProblem(row.city) ? row.city.trim() : "";
  return {
    experienceYears: isExperienceYears(row.experience_years) ? row.experience_years : null,
    interviewMode: isInterviewMode(row.interview_mode) ? row.interview_mode : null,
    city,
    appliedVia: isAppliedVia(row.applied_via) ? row.applied_via : null,
    processWeeks: isProcessWeeks(row.process_weeks) ? row.process_weeks : null,
  };
}

export function experienceLabel(years: number): string {
  if (years === 0) return "Fresher at the time";
  return `${years} ${years === 1 ? "year" : "years"} experience`;
}

export type PublishField =
  | "company"
  | "interviewDate"
  | "difficulty"
  | "interviewMode"
  | "city"
  | "role"
  | "experienceYears"
  | "result"
  | "skills"
  | "processWeeks"
  | "rounds"
  | "summary"
  | "price"
  | "agreement";

export type PublishProblem = {
  field: PublishField;
  message: string;
  /** For rounds: the round, from 0, and the field on the form. */
  round?: number;
  at?: string;
};

export type PublishGuide = {
  guideType: GuideType;
  company: string;
  role: string;
  /** "YYYY-MM" or "YYYY-MM-DD". Only the month counts. */
  interviewDate: string | null;
  result: string | null;
  difficulty: string | null;
  experienceYears: number | null;
  interviewMode: InterviewMode | null;
  city: string;
  skills: string[];
  summary: string;
  rounds: VaultRound[];
  /** Optional: only a value that could not be saved is a problem. */
  processWeeks?: number | null;
  priceProblem: string | null;
  agreed: boolean;
};

function monthProblem(value: string | null, now: Date): string | null {
  if (!value) return "Choose the month of the interview.";
  const month = /^(\d{4}-(0[1-9]|1[0-2]))(-\d{2})?$/.exec(value)?.[1];
  if (!month) return "Choose the month of the interview.";
  // A day's grace, so a seller ahead of UTC can pick the month that just began.
  const latest = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 7);
  return month > latest ? "The interview month cannot be in the future." : null;
}

function yearsProblem(years: number | null): string | null {
  if (years === null) return "Enter your years of experience at the time. Enter 0 if you were a fresher.";
  return isExperienceYears(years) ? null : `Enter whole years, from 0 to ${EXPERIENCE_YEARS_MAX}.`;
}

/**
 * Everything still needed, in the order of the form. `studioReady` and
 * `factsReady` are false while their columns are missing from the database.
 */
export function publishProblems(
  guide: PublishGuide,
  options: { studioReady: boolean; factsReady: boolean; now?: Date },
): PublishProblem[] {
  const { factsReady, studioReady, now = new Date() } = options;
  const checks: [PublishField, string | null][] = [
    ["company", guide.company.trim() ? null : "Enter the company."],
    ["interviewDate", monthProblem(guide.interviewDate, now)],
    ["difficulty", guide.difficulty ? null : "Choose the difficulty."],
    ["interviewMode", !factsReady || guide.interviewMode ? null : "Choose online, in person or both."],
    [
      "city",
      !factsReady ? null : guide.city.trim() ? cityProblem(guide.city) : "Enter the city, or Remote.",
    ],
    ["role", guide.role.trim() ? null : "Enter the job role."],
    ["experienceYears", factsReady ? yearsProblem(guide.experienceYears) : null],
    ["result", guide.result ? null : 'Choose an outcome. "Prefer not to say" counts.'],
    ["skills", guide.skills.some((skill) => skill.trim()) ? null : "Add at least one skill."],
    [
      "processWeeks",
      !factsReady || guide.processWeeks == null || isProcessWeeks(guide.processWeeks)
        ? null
        : `Enter whole weeks, from 0 to ${PROCESS_WEEKS_MAX}, or leave it blank.`,
    ],
    ["rounds", null],
    ["summary", studioReady ? freeSummaryProblem(guide.summary) : null],
    ["price", guide.priceProblem],
    ["agreement", guide.agreed ? null : "Accept the seller agreement."],
  ];
  return checks.flatMap(([field, message]): PublishProblem[] => {
    // One line for each round and question, so each can be opened.
    if (field === "rounds") {
      return roundsGaps(studioReady ? guide.guideType : null, guide.rounds).map(({ message, round, at }) => ({
        field,
        message,
        round,
        at,
      }));
    }
    return message ? [{ field, message }] : [];
  });
}

const APPLIED_VIA_SENTENCE: Record<AppliedVia, string> = {
  job_site: "Applied through a job site",
  referral: "Applied through a referral",
  campus: "Applied on campus",
  recruiter: "Applied through a recruiter",
  other: "Applied another way",
};

function weeksLabel(weeks: number): string {
  if (weeks === 0) return "Under a week to result";
  return `${weeks} ${weeks === 1 ? "week" : "weeks"} to result`;
}

/** Short facts for the guide card; `all` adds what only the guide page shows. */
export function factLabels(facts: GuideFacts | null | undefined, options: { all?: boolean } = {}): string[] {
  if (!facts) return [];
  const { experienceYears, interviewMode, city, appliedVia, processWeeks } = facts;
  return [
    experienceYears === null ? "" : experienceLabel(experienceYears),
    interviewMode ? INTERVIEW_MODE_LABELS[interviewMode] : "",
    city,
    options.all && appliedVia ? APPLIED_VIA_SENTENCE[appliedVia] : "",
    options.all && processWeeks !== null ? weeksLabel(processWeeks) : "",
  ].filter(Boolean);
}
