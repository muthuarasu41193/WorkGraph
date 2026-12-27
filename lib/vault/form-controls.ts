import type { VaultRound } from "@/lib/vault";
import { questionHasContent } from "@/lib/vault/rounds";
import { plainText, ROUND_FIELDS } from "@/lib/vault/studio";

const DEFAULT_ROUND_NAME = /^Round \d+$/;

/** Default names follow their position; names the seller typed are kept. */
export function removeRoundAt(rounds: readonly VaultRound[], index: number): VaultRound[] {
  return rounds
    .filter((_, at) => at !== index)
    .map((round, at) => (DEFAULT_ROUND_NAME.test(round.name) ? { ...round, name: `Round ${at + 1}` } : round));
}

/** True once removing the round would lose something the seller typed. */
export function roundHasContent(round: VaultRound): boolean {
  const name = round.name.trim();
  if (name && !DEFAULT_ROUND_NAME.test(name)) return true;
  if ((round.duration ?? "").trim()) return true;
  if (round.questions?.some(questionHasContent) || round.advice || round.tips || round.format) return true;
  if (round.difficulty || round.topics?.length || round.skills?.length) return true;
  return ROUND_FIELDS.some(({ key }) => plainText(round[key] ?? "") !== "");
}

/** Nothing typed yet, so there is no reason to create a draft. */
export function isBlankDraft(draft: { texts: readonly string[]; rounds: readonly VaultRound[] }): boolean {
  return (
    draft.texts.every((text) => plainText(text) === "") &&
    draft.rounds.length <= 1 &&
    !draft.rounds.some(roundHasContent)
  );
}
