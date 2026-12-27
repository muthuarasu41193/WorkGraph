/**
 * The guide studio's template rules and the free preview. Pure, so the sell form
 * and the server apply the same ones.
 */
import { redact } from "@/lib/questions/redact";
import type { VaultRound } from "@/lib/vault";

import type { GuideType } from "./price-bands";
import {
  MAX_ROUNDS,
  questionHasContent,
  readRoundExtras,
  ROUND_LABEL_MAX,
  ROUND_TEXT_MAX,
  roundProblem,
  type VaultQuestion,
} from "./rounds";

export { MAX_ROUNDS, ROUND_TEXT_MAX };

export const SUMMARY_MIN = 80;
export const SUMMARY_MAX = 600;
const OPENING_MAX = 300;
const OPENING_SHARE = 0.3;

/** The fields of one round in the template, beyond its name. All optional. */
export const ROUND_FIELDS = [
  { key: "when", label: "When", hint: "e.g. Week 1, two days after the call", long: false },
  { key: "description", label: "What happened", hint: "Format, who was there, how long", long: true },
  { key: "asked", label: "What was asked", hint: "In your own words", long: true },
  { key: "answered", label: "How I answered", hint: "What you said or did", long: true },
  { key: "mistakes", label: "Mistakes", hint: "What you would do differently", long: true },
] as const;

function text(value: unknown, max = ROUND_TEXT_MAX): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/** Why these rounds cannot be saved whole. Saying so beats cutting a seller's text. */
export function roundsProblem(value: unknown): string | null {
  if (!Array.isArray(value)) return "Rounds must be a list.";
  if (value.length > MAX_ROUNDS) return `A guide holds up to ${MAX_ROUNDS} rounds.`;
  for (const [index, round] of value.entries()) {
    if (!round || typeof round !== "object") return `Round ${index + 1} is not readable.`;
    const problem = roundProblem(round as Record<string, unknown>, index + 1);
    if (problem) return problem;
  }
  return null;
}

/** Keeps the known fields of each round, whatever the request body held. */
export function normalizeRounds(value: unknown): VaultRound[] {
  if (!Array.isArray(value)) return [];
  const rounds = value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .slice(0, MAX_ROUNDS);
  const extras = readRoundExtras(rounds);
  return rounds.map((round, index) => ({
      name: text(round.name, ROUND_LABEL_MAX),
      description: text(round.description),
      duration: text(round.duration, ROUND_LABEL_MAX),
      when: text(round.when, ROUND_LABEL_MAX),
      asked: text(round.asked),
      answered: text(round.answered),
      mistakes: text(round.mistakes),
      ...extras[index],
  }));
}

/** Older drafts hold editor HTML in round fields. */
export function plainText(value: string): string {
  return value
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

export function summaryProblem(summary: string): string | null {
  if (summary.length > SUMMARY_MAX) return `Keep the free summary under ${SUMMARY_MAX} characters.`;
  if (redact(summary).removed) {
    return "The free summary cannot hold email addresses, phone numbers or links.";
  }
  return null;
}

export function freeSummaryProblem(value: string): string | null {
  const summary = value.trim();
  if (summary.length < SUMMARY_MIN) {
    return `Write a free summary of at least ${SUMMARY_MIN} characters, so buyers can judge the guide.`;
  }
  return summaryProblem(summary);
}

/** A round says what happened, what was asked, or lists its questions. */
export function roundIsFilled(round: VaultRound): boolean {
  return (
    Boolean(round.questions?.some(questionHasContent)) ||
    Boolean(plainText(`${round.description ?? ""} ${round.asked ?? ""}`))
  );
}

/** One thing still to fill in under the rounds. */
export type RoundGap = {
  message: string;
  /** Position of the round, from 0. */
  round: number;
  /** The id of the field on the sell form. */
  at: string;
  /** How many required parts are missing. */
  missing: number;
};

function missingParts(question: VaultQuestion) {
  return [
    { key: "question", label: "the question", missing: !question.question?.trim() },
    { key: "category", label: "the category", missing: !question.category },
    { key: "answered", label: "how you answered", missing: !question.answered?.trim() },
  ].filter((part) => part.missing);
}

const listed = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]!;

function oneRoundGaps(round: VaultRound, index: number): RoundGap[] {
  const gaps: RoundGap[] = [];
  const name = Boolean(round.name?.trim());
  const filled = roundIsFilled(round);
  if (!name || !filled) {
    gaps.push({
      message: `Round ${index + 1} needs a name, and what happened or a question.`,
      round: index,
      at: `round-${index}-${name ? "description" : "name"}`,
      missing: (name ? 0 : 1) + (filled ? 0 : 1),
    });
  }
  // A question nobody typed in is not saved, so it asks for nothing.
  (round.questions ?? []).forEach((question, at) => {
    if (!questionHasContent(question)) return;
    const parts = missingParts(question);
    if (parts.length === 0) return;
    gaps.push({
      message: `Round ${index + 1}, question ${at + 1}: add ${listed(parts.map((part) => part.label))}.`,
      round: index,
      at: `${question.id}-${parts[0]!.key}`,
      missing: parts.length,
    });
  });
  return gaps;
}

function roundCountProblem(guideType: GuideType | null, count: number): string | null {
  if (count === 0) return "Add at least one round.";
  if (guideType === "single_round" && count !== 1) {
    return "A single round note has exactly one round. Choose the full guide for more.";
  }
  if (guideType === "full_guide" && count < 2) {
    return "A full guide has at least two rounds. Choose the single round note for one.";
  }
  return null;
}

/** `guideType` is null while the database has no guide types, so any number of rounds passes. */
export function roundsGaps(guideType: GuideType | null, rounds: VaultRound[]): RoundGap[] {
  const count = roundCountProblem(guideType, rounds.length);
  return [
    ...(count ? [{ message: count, round: 0, at: "round-0-name", missing: 1 }] : []),
    ...rounds.flatMap(oneRoundGaps),
  ];
}

export function roundsContentProblem(guideType: GuideType | null, rounds: VaultRound[]): string | null {
  return roundsGaps(guideType, rounds)[0]?.message ?? null;
}

/** Why a question is not complete, for a guide already on sale whatever its template. */
export function questionsProblem(rounds: VaultRound[]): string | null {
  const gap = rounds.flatMap(oneRoundGaps).find((item) => !item.at.startsWith("round-"));
  return gap?.message ?? null;
}

/** Null when the guide fills the template well enough to publish. */
export function templateProblem(guide: {
  guideType: GuideType;
  company: string;
  role: string;
  summary: string;
  rounds: VaultRound[];
}): string | null {
  if (!guide.company.trim()) return "Company is required.";
  if (!guide.role.trim()) return "Job role is required.";

  return freeSummaryProblem(guide.summary) ?? roundsContentProblem(guide.guideType, guide.rounds);
}

/** The first part of round one. Never the answers or mistakes, never the whole text. */
export function roundOpening(round: VaultRound | undefined): string {
  if (!round) return "";
  const source = [round.description, round.asked].filter(Boolean).join("\n").slice(0, ROUND_TEXT_MAX);
  // Contact details come out before the cut, so half a number cannot slip through.
  const full = redact(plainText(source).replace(/\s+/g, " ").trim()).text;
  const cut = Math.min(OPENING_MAX, Math.floor(full.length * OPENING_SHARE));
  return cut > 0 ? `${full.slice(0, cut)}…` : "";
}

export function buildFreePreview(summary: string, rounds: VaultRound[]) {
  return { summary: redact(summary.trim().slice(0, SUMMARY_MAX)).text, opening: roundOpening(rounds[0]) };
}
