/** The contributor wizard: its steps, where a draft is resumed, and how complete it is. */
import type { VaultRound } from "@/lib/vault";

import type { PublishProblem } from "./required-fields";
import { MAX_ROUNDS, questionHasContent } from "./rounds";
import { roundsGaps } from "./studio";

const SECTIONS = [
  { key: "company", label: "Company" },
  { key: "role", label: "Role" },
  { key: "round", label: "Round" },
  { key: "more", label: "More questions" },
  { key: "prep", label: "Prep plan" },
  { key: "publish", label: "Preview and price" },
] as const;

export type SectionKey = (typeof SECTIONS)[number]["key"];
export type WizardStep = { key: SectionKey; label: string; round?: number };

/** Rounds after the first are stored from here, so saved section numbers keep their meaning. */
const ROUND_BASE = 100;

/** One step for each round, between the facts and the closing sections. */
export function buildSteps(roundCount: number): WizardStep[] {
  return SECTIONS.flatMap((section): WizardStep[] =>
    section.key === "round"
      ? Array.from({ length: roundCount }, (_, round) => ({ key: "round", label: `Round ${round + 1}`, round }))
      : [{ ...section }],
  );
}

export function stepOf(steps: WizardStep[], key: SectionKey, round = 0): number {
  const found = steps.findIndex((step) => step.key === key && (step.round ?? 0) === round);
  return Math.max(found, 0);
}

/** What `draft_step` holds. 0 to 5 are the sections, as drafts from the old form saved them. */
export function storedStep(step: WizardStep): number {
  return step.round ? ROUND_BASE + step.round : SECTIONS.findIndex((section) => section.key === step.key);
}

export function isDraftStep(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isInteger(value)) return false;
  return (value >= 0 && value < SECTIONS.length) || (value > ROUND_BASE && value < ROUND_BASE + MAX_ROUNDS);
}

/** The step a draft was left on. A removed round falls back to the last one. */
export function stepFromStored(stored: number, roundCount: number): number {
  if (!isDraftStep(stored)) return 0;
  const steps = buildSteps(roundCount);
  if (stored > ROUND_BASE) return stepOf(steps, "round", Math.min(stored - ROUND_BASE, roundCount - 1));
  return stepOf(steps, SECTIONS[stored]!.key, 0);
}

export type ProgressOptions = {
  factsReady: boolean;
  studioReady: boolean;
  /** False once the guide is on sale, when the price is fixed. */
  price: boolean;
  /** False when the agreement is not asked for. */
  agreement: boolean;
};

export type Progress = { done: number; total: number; percent: number };

/** Company, month, difficulty, role, outcome and skills are always asked. */
const ALWAYS_REQUIRED = 6;
/** Interview mode, city and years of experience. */
const FACTS_REQUIRED = 3;
const QUESTION_PARTS = 3;
const ROUND_PARTS = 2;

/** Required items only. Optional fields never lower the figure. */
export function requiredProgress(
  problems: PublishProblem[],
  rounds: VaultRound[],
  options: ProgressOptions,
): Progress {
  const gaps = roundsGaps(null, rounds);
  // The guide type's round count is one item more, when it is not met.
  const countGaps = problems.filter(
    (problem) => problem.field === "rounds" && !gaps.some((gap) => gap.message === problem.message),
  ).length;
  const missing =
    problems.filter((problem) => problem.field !== "rounds" && problem.field !== "processWeeks").length +
    countGaps +
    gaps.reduce((sum, gap) => sum + gap.missing, 0);
  const questions = rounds.flatMap((round) => (round.questions ?? []).filter(questionHasContent));
  const total =
    ALWAYS_REQUIRED +
    (options.factsReady ? FACTS_REQUIRED : 0) +
    (options.studioReady ? 1 : 0) +
    (options.price ? 1 : 0) +
    (options.agreement ? 1 : 0) +
    rounds.length * ROUND_PARTS +
    questions.length * QUESTION_PARTS +
    countGaps;
  const done = Math.max(total - missing, 0);
  return { done, total, percent: total ? Math.floor((done / total) * 100) : 100 };
}
