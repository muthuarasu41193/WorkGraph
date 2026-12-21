import { z } from "zod";

import { COMPANY_SLUG_PATTERN } from "@/lib/billing/sprint";
import { PLAN_KEY_PATTERN } from "@/lib/plans/types";

const experienceIdSchema = z.string().uuid();

/** Pass order: `{ kind: "pass", planId }` or legacy `{ planId }`. Extra keys (e.g. amount) are ignored. */
const passOrderBodySchema = z.object({
  kind: z.literal("pass").optional(),
  planId: z.string().regex(PLAN_KEY_PATTERN),
});

const vaultOrderBodySchema = z.object({
  kind: z.literal("vault"),
  experienceId: experienceIdSchema,
});

const sprintOrderBodySchema = z.object({
  kind: z.literal("sprint"),
  companySlug: z.string().regex(COMPANY_SLUG_PATTERN),
});

export const razorpayOrderBodySchema = z.union([passOrderBodySchema, vaultOrderBodySchema, sprintOrderBodySchema]);

export const razorpayVerifyBodySchema = z.object({
  razorpay_order_id: z.string().trim().min(1).max(64),
  razorpay_payment_id: z.string().trim().min(1).max(64),
  razorpay_signature: z.string().trim().min(1).max(256),
});

export type RazorpayOrderBody = z.infer<typeof razorpayOrderBodySchema>;
export type RazorpayVerifyBody = z.infer<typeof razorpayVerifyBodySchema>;

export function isVaultOrderBody(
  body: RazorpayOrderBody,
): body is z.infer<typeof vaultOrderBodySchema> {
  return "kind" in body && body.kind === "vault";
}

export function isSprintOrderBody(
  body: RazorpayOrderBody,
): body is z.infer<typeof sprintOrderBodySchema> {
  return "kind" in body && body.kind === "sprint";
}
