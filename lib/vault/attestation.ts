/**
 * What a seller confirms before every publish, together with the Seller Terms
 * (./seller-terms.ts). Written without a lawyer. Have one review it.
 */

export const VAULT_ATTESTATION_VERSION = "2026-12-21";

export const VAULT_ATTESTATION_COPY = [
  "This guide is my own firsthand interview experience, written in my own words, and truthful as far as I know.",
  "I did not agree to keep any of it confidential, and sharing it breaks no agreement or duty I owe.",
  "It copies nothing from other platforms and contains no employer materials, test content or other people's personal details.",
  "I am responsible for this guide and will cover claims that arise from it, as the Seller Terms describe.",
] as const;

export const VAULT_CONTRIBUTOR_GUIDANCE = [
  "Write about interviews you personally attended. Do not invent rounds or outcomes.",
  "Do not paste confidential take-homes, NDAs, or other people’s names, emails, or phone numbers.",
  "Do not scrape or republish posts from LinkedIn, Reddit, X, GitHub, or similar platforms — link to the original source instead if you want to cite it.",
  "Outcomes you enter are self-reported estimates of what happened, not proof of hiring decisions.",
] as const;

export function isCurrentAttestationVersion(version: string | null | undefined): boolean {
  return version === VAULT_ATTESTATION_VERSION;
}

export function requireAttestationForPublish(input: {
  attestationAccepted: boolean;
  attestationVersion?: string | null;
}): { ok: true; version: string } | { ok: false; error: string } {
  if (!input.attestationAccepted) {
    return {
      ok: false,
      error: "Accept the contributor attestation before publishing.",
    };
  }
  const version = input.attestationVersion?.trim() || VAULT_ATTESTATION_VERSION;
  if (!isCurrentAttestationVersion(version)) {
    return {
      ok: false,
      error: "Accept the current contributor attestation before publishing.",
    };
  }
  return { ok: true, version };
}
