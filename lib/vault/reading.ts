/**
 * What the guide page shows around the guide text: the contents of a locked
 * guide, and the overview of an open one. Pure, so both can be tested.
 */
import type { VaultExperience, VaultRound } from "@/lib/vault";
import { QUESTION_FIELDS } from "./rounds";

export type LockedContents = {
  /** Round names and question counts. Never any guide text. */
  rounds: { name: string; questionCount: number }[];
  questionCount: number;
  /** Labels of the sections the contributor filled in. */
  sections: string[];
};

type Paid = Pick<VaultExperience, "rounds_data" | "questions_html" | "tips_html">;

const ROUND_SECTIONS: [keyof VaultRound, string][] = [
  ["description", "What happened"],
  ["asked", "What was asked"],
  ["answered", "How I answered"],
  ["mistakes", "Mistakes"],
  ["format", "Round format"],
  ["topics", "Topics covered"],
  ["skills", "Skills evaluated"],
  ["advice", "Preparation advice"],
  ["tips", "Round tips"],
];

const filled = (value: unknown) => (Array.isArray(value) ? value.length > 0 : Boolean(String(value ?? "").trim()));

export function buildLockedContents({ rounds_data, questions_html, tips_html }: Paid): LockedContents {
  const sections = new Set<string>();
  const questions = rounds_data.flatMap((round) => round.questions ?? []);
  for (const [key, label] of ROUND_SECTIONS) {
    if (rounds_data.some((round) => filled(round[key]))) sections.add(label);
  }
  for (const { key, label } of QUESTION_FIELDS) {
    if (questions.some((question) => filled(question[key]))) sections.add(label);
  }
  if (questions_html.trim()) sections.add("Questions asked");
  if (tips_html.trim()) sections.add("Tips and preparation");
  return {
    rounds: rounds_data.map((round, index) => ({
      name: round.name.trim().slice(0, 120) || `Round ${index + 1}`,
      questionCount: round.questions?.length ?? 0,
    })),
    questionCount: questions.length,
    sections: [...sections],
  };
}

export type GuideOverview = {
  skills: string[];
  topics: string[];
  advice: { round: string; text: string }[];
};

/** First spelling wins, so "Payments" and "payments" show once. */
function unique(values: (string | undefined)[]): string[] {
  const seen = new Map<string, string>();
  for (const value of values) {
    const label = value?.trim();
    if (label && !seen.has(label.toLowerCase())) seen.set(label.toLowerCase(), label);
  }
  return [...seen.values()];
}

/** Gathered from the contributor's own rounds. Nothing here is written for them. */
export function buildGuideOverview(rounds: readonly VaultRound[]): GuideOverview {
  return {
    skills: unique(
      rounds.flatMap((round) => [...(round.skills ?? []), ...(round.questions ?? []).map((q) => q.skill)]),
    ),
    topics: unique(rounds.flatMap((round) => round.topics ?? [])),
    advice: rounds.flatMap((round, index) =>
      round.advice?.trim() ? [{ round: round.name.trim() || `Round ${index + 1}`, text: round.advice.trim() }] : [],
    ),
  };
}
