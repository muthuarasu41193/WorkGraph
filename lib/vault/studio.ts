/**
 * The guide studio's template rules and the free preview. Pure, so the sell form
 * and the server apply the same ones.
 */
import { redact } from "@/lib/questions/redact";
import type { VaultRound } from "@/lib/vault";

import type { GuideType } from "./price-bands";

export const SUMMARY_MIN = 80;
export const SUMMARY_MAX = 600;
export const MAX_ROUNDS = 20;
export const ROUND_TEXT_MAX = 10_000;
const ROUND_LABEL_MAX = 120;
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
    for (const [key, field] of Object.entries(round as Record<string, unknown>)) {
      const max = key === "name" || key === "duration" || key === "when" ? ROUND_LABEL_MAX : ROUND_TEXT_MAX;
      if (typeof field === "string" && field.length > max) {
        return `Round ${index + 1} has a field over ${max} characters. Shorten it to save.`;
      }
    }
  }
  return null;
}

/** Keeps the known fields of each round, whatever the request body held. */
export function normalizeRounds(value: unknown): VaultRound[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .slice(0, MAX_ROUNDS)
    .map((round) => ({
      name: text(round.name, ROUND_LABEL_MAX),
      description: text(round.description),
      duration: text(round.duration, ROUND_LABEL_MAX),
      when: text(round.when, ROUND_LABEL_MAX),
      asked: text(round.asked),
      answered: text(round.answered),
      mistakes: text(round.mistakes),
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

/** `guideType` is null while the database has no guide types, so any number of rounds passes. */
export function roundsContentProblem(guideType: GuideType | null, rounds: VaultRound[]): string | null {
  if (rounds.length === 0) return "Add at least one round.";
  if (guideType === "single_round" && rounds.length !== 1) {
    return "A single round note has exactly one round. Choose the full guide for more.";
  }
  if (guideType === "full_guide" && rounds.length < 2) {
    return "A full guide has at least two rounds. Choose the single round note for one.";
  }
  const empty = rounds.findIndex(
    (round) => !round.name?.trim() || !plainText(`${round.description ?? ""} ${round.asked ?? ""}`),
  );
  return empty === -1 ? null : `Round ${empty + 1} needs a name, and what happened or what was asked.`;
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
