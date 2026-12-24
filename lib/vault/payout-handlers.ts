/**
 * The rules behind the payout routes. The routes resolve who is asking; nothing
 * here takes an identity from the request body.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { logRouteError } from "../security/log";

import { parsePayoutDetails } from "./payouts";
import { deletePayoutDetails, recordPayout, savePayoutDetails } from "./payouts-store";

export type PayoutHttpResult = { status: number; body: Record<string, unknown> };

const reply = (status: number, error: string): PayoutHttpResult => ({ status, body: { ok: false, error } });
const NOT_OPEN = "Payouts are not open yet.";
const SIGN_IN = "Sign in again to continue.";
const UNAVAILABLE = "Payout details are not available right now. Try again later.";

export async function handleSavePayoutDetails(input: {
  open: boolean;
  userId: string | null;
  body: unknown;
  db: SupabaseClient | null;
  rateLimit: (key: string) => { allowed: boolean };
}): Promise<PayoutHttpResult> {
  if (!input.open) return reply(404, NOT_OPEN);
  if (!input.userId) return reply(401, SIGN_IN);
  if (!input.rateLimit(`vault-payout-details:${input.userId}`).allowed) {
    return reply(429, "Too many tries. Wait a few minutes and save again.");
  }
  const parsed = parsePayoutDetails(input.body);
  if (!parsed.ok) return { status: 400, body: { ok: false, errors: parsed.errors } };
  if (!input.db) return reply(503, UNAVAILABLE);
  try {
    await savePayoutDetails(input.db, input.userId, parsed.value);
  } catch (error) {
    logRouteError("vault/payout-details", error);
    return reply(503, UNAVAILABLE);
  }
  return { status: 200, body: { ok: true } };
}

/** Removing is allowed with payouts off: it only takes data away. */
export async function handleRemovePayoutDetails(input: {
  userId: string | null;
  db: SupabaseClient | null;
}): Promise<PayoutHttpResult> {
  if (!input.userId) return reply(401, SIGN_IN);
  if (!input.db) return reply(503, UNAVAILABLE);
  try {
    await deletePayoutDetails(input.db, input.userId);
  } catch (error) {
    logRouteError("vault/payout-details", error);
    return reply(503, UNAVAILABLE);
  }
  return { status: 200, body: { ok: true } };
}

const isDate = (value: string) => {
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
};

const payoutSchema = z.object({
  sellerId: z.string().uuid(),
  purchaseIds: z.array(z.string().uuid()).min(1).max(2000),
  expectedTotalInr: z.number().positive().finite(),
  deductedInr: z.number().min(0).finite(),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isDate),
  reference: z.string().trim().min(3).max(80),
});

/** India is ahead of UTC, so today's date there can be tomorrow's in UTC. */
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export async function handleRecordPayout(input: {
  open: boolean;
  actorId: string;
  body: unknown;
  db: SupabaseClient | null;
  now?: Date;
}): Promise<PayoutHttpResult> {
  if (!input.open) return reply(404, NOT_OPEN);
  const parsed = payoutSchema.safeParse(input.body);
  const now = input.now ?? new Date();
  const today = new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
  if (!parsed.success || parsed.data.paidOn > today) {
    return reply(400, "Check the date paid, the payment reference and the deduction.");
  }
  if (!input.db) return reply(503, "Admin tools are unavailable.");
  try {
    const result = await recordPayout(input.db, { ...parsed.data, actorId: input.actorId }, now);
    return result.ok ? { status: 200, body: { ok: true, amountInr: result.amountInr } } : reply(result.status, result.error);
  } catch (error) {
    logRouteError("vault/admin-payout", error);
    return reply(500, "The payout could not be recorded.");
  }
}
