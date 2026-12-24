/**
 * The server's check of the guide facts, and of every required field when a guide
 * moves to published. Guides already published are left as they are.
 */
import type { VaultExperienceInsert, VaultRound } from "@/lib/vault";

import {
  cityProblem,
  EMPTY_FACTS,
  EXPERIENCE_YEARS_MAX,
  isAppliedVia,
  isExperienceYears,
  isInterviewMode,
  isProcessWeeks,
  PROCESS_WEEKS_MAX,
  publishProblems,
  type GuideFacts,
} from "./required-fields";
import { normalizeRounds } from "./studio";
import { DEFAULT_STUDIO_FIELDS, type StudioFields } from "./studio-store";

export type FactStoredGuide = {
  status: string;
  company: string;
  role: string;
  skills: string[] | null;
  difficulty: string | null;
  result: string | null;
  interview_date: string | null;
};

export type FactRuleReads = {
  /** `ready` is false while the columns are missing. */
  facts: () => Promise<{ ready: boolean; fields?: GuideFacts }>;
  studio: () => Promise<{ ready: boolean; fields?: StudioFields }>;
  storedRounds: () => Promise<unknown>;
};

export type FactRuleResult =
  | { ok: true; columns: Record<string, unknown> }
  | { ok: false; error: string };

const refuse = (error: string): FactRuleResult => ({ ok: false, error });

/** Why a sent value cannot be saved. Null clears a field, so it passes. */
function valueProblem(input: VaultExperienceInsert): string | null {
  const { experience_years, interview_mode, city, applied_via, process_weeks } = input;
  if (experience_years != null && !isExperienceYears(experience_years)) {
    return `Enter whole years of experience, from 0 to ${EXPERIENCE_YEARS_MAX}.`;
  }
  if (interview_mode != null && !isInterviewMode(interview_mode)) return "Choose online, in person or both.";
  if (city !== undefined && typeof city !== "string") return "The city must be text.";
  if (city && cityProblem(city)) return cityProblem(city);
  if (applied_via != null && !isAppliedVia(applied_via)) return "Choose how you applied from the list.";
  if (process_weeks != null && !isProcessWeeks(process_weeks)) {
    return `Enter whole weeks, from 0 to ${PROCESS_WEEKS_MAX}.`;
  }
  return null;
}

function sentColumns(input: VaultExperienceInsert): Record<string, unknown> {
  const columns: Record<string, unknown> = {};
  if (input.experience_years !== undefined) columns.experience_years = input.experience_years;
  if (input.interview_mode !== undefined) columns.interview_mode = input.interview_mode;
  if (input.city !== undefined) columns.city = input.city.trim();
  if (input.applied_via !== undefined) columns.applied_via = input.applied_via;
  if (input.process_weeks !== undefined) columns.process_weeks = input.process_weeks;
  return columns;
}

const sentOr = <T>(sent: T | undefined, stored: T): T => (sent === undefined ? stored : sent);

export async function checkFactRules(
  input: VaultExperienceInsert,
  stored: FactStoredGuide,
  reads: FactRuleReads,
): Promise<FactRuleResult> {
  const problem = valueProblem(input);
  if (problem) return refuse(problem);

  const publishing = input.status === "published" && stored.status !== "published";
  const sent = sentColumns(input);
  if (!publishing && Object.keys(sent).length === 0) return { ok: true, columns: {} };

  const facts = await reads.facts();
  const columns = facts.ready ? sent : {};
  if (!publishing) return { ok: true, columns };

  const current = facts.fields ?? EMPTY_FACTS;
  const studio = await reads.studio();
  const fields = studio.fields ?? DEFAULT_STUDIO_FIELDS;
  const rounds: VaultRound[] = normalizeRounds(input.rounds_data ?? (await reads.storedRounds()));
  const [first] = publishProblems(
    {
      guideType: input.guide_type ?? fields.guideType,
      company: input.company ?? stored.company ?? "",
      role: input.role ?? stored.role ?? "",
      interviewDate: sentOr(input.interview_date, stored.interview_date),
      result: sentOr(input.result, stored.result as VaultExperienceInsert["result"]) ?? null,
      difficulty: sentOr(input.difficulty, stored.difficulty as VaultExperienceInsert["difficulty"]) ?? null,
      experienceYears: sentOr(input.experience_years, current.experienceYears),
      interviewMode: sentOr(input.interview_mode, current.interviewMode),
      city: input.city ?? current.city,
      skills: (input.skills ?? stored.skills ?? []).map(String),
      summary: input.preview_summary ?? fields.summary,
      rounds,
      // The price band and the agreement have their own checks.
      priceProblem: null,
      agreed: true,
    },
    { studioReady: studio.ready, factsReady: facts.ready },
  );
  return first ? refuse(first.message) : { ok: true, columns };
}
