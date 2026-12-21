/**
 * Keeps proof of what a seller accepted, and builds the copy emailed to them.
 * Server only. Rows are written with the service role and never changed.
 */
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { SendEmailInput } from "@/lib/email/workgraph-mail";
import { VAULT_ATTESTATION_COPY, VAULT_ATTESTATION_VERSION } from "./attestation";
import { SELLER_TERMS_VERSION, sellerTermsText } from "./seller-terms";

export type AgreementContext = { ip?: string | null; userAgent?: string | null };

export type AgreementInput = AgreementContext & {
  sellerId: string;
  sellerEmail: string | null;
  guideId: string;
  acceptedAt: string;
};

/** Everything the seller ticked, as one document. */
export function agreementText(): string {
  const promises = VAULT_ATTESTATION_COPY.map((line) => `- ${line}`).join("\n");
  return `${sellerTermsText()}\n\nConfirmations (version ${VAULT_ATTESTATION_VERSION})\n${promises}`;
}

/** Postgres and PostgREST codes for a table that has not been created yet. */
const MISSING_TABLE = new Set(["42P01", "PGRST205"]);

/**
 * "table-missing" lets publishing carry on before the migration is run. Any
 * other failure throws, so a guide is never published without its record.
 */
export async function recordSellerAgreement(
  admin: SupabaseClient,
  input: AgreementInput,
): Promise<"recorded" | "table-missing"> {
  const text = agreementText();
  const { error } = await admin.from("vault_seller_agreements").insert({
    seller_id: input.sellerId,
    seller_email: input.sellerEmail,
    guide_id: input.guideId,
    terms_version: SELLER_TERMS_VERSION,
    attestation_version: VAULT_ATTESTATION_VERSION,
    terms_text: text,
    terms_sha256: createHash("sha256").update(text).digest("hex"),
    accepted_at: input.acceptedAt,
    ip_address: input.ip?.slice(0, 80) || null,
    user_agent: input.userAgent?.slice(0, 400) || null,
  });
  if (!error) return "recorded";
  if (MISSING_TABLE.has(error.code ?? "")) return "table-missing";
  throw new Error(`seller agreement not recorded: ${error.code ?? "unknown"}`);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function buildSellerAgreementEmail(input: {
  to: string;
  guideId: string;
  acceptedAt: string;
}): SendEmailInput {
  const text = [
    "Your copy of the terms you accepted when you published a guide on WorkGraph.",
    `Guide: ${input.guideId}`,
    `Accepted: ${input.acceptedAt}`,
    "",
    agreementText(),
  ].join("\n");
  return {
    to: input.to,
    subject: `Your copy of the WorkGraph Seller Terms (version ${SELLER_TERMS_VERSION})`,
    text,
    html: `<pre style="white-space:pre-wrap;font-family:system-ui,sans-serif">${escapeHtml(text)}</pre>`,
  };
}
