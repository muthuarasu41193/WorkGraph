import type { VaultRound } from "@/lib/vault";

/** Stubs, to be written after the tests have failed. */
export function removeRoundAt(rounds: readonly VaultRound[], _index: number): VaultRound[] {
  return [...rounds];
}

export function roundHasContent(_round: VaultRound): boolean {
  return false;
}

export function isBlankDraft(_draft: { texts: readonly string[]; rounds: readonly VaultRound[] }): boolean {
  return false;
}
