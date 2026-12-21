/** Service-role reads for Company Sprint and the paywall switch. Server-only. */
import { cache } from "react";

import { isMissingRelationError } from "@/lib/db/missing-relation";
import type { ClaimStatus } from "@/lib/prep-pack/countdown-access";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { BillingError } from "./errors";
import { countdownPaywallEnabled } from "./paywall";
import { activeSprints, type ActiveSprint, type SprintPayment } from "./sprint";

const SPRINT_ROWS = 200;

/** Every paid Sprint row of one person. Throws when payments cannot be read. */
async function readSprintPayments(userId: string): Promise<SprintPayment[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  const { data, error } = await admin
    .from("payments")
    .select("plan_id, status, granted_until")
    .eq("user_id", userId)
    .eq("status", "paid")
    .like("plan_id", "sprint\\_30:%")
    .limit(SPRINT_ROWS);
  if (error) {
    if (isMissingRelationError(error)) return [];
    throw new BillingError("Could not read your access.", 500, "sprint_read_failed");
  }
  return (data ?? []).map((row) => ({
    planId: String(row.plan_id),
    status: String(row.status),
    grantedUntil: typeof row.granted_until === "string" ? row.granted_until : null,
  }));
}

export async function listActiveSprints(userId: string, now: Date = new Date()): Promise<ActiveSprint[]> {
  return activeSprints(await readSprintPayments(userId), now);
}

export async function readSprintExpiry(userId: string, planId: string): Promise<Date | null> {
  const ends = (await readSprintPayments(userId))
    .filter((row) => row.planId === planId && row.grantedUntil)
    .map((row) => new Date(row.grantedUntil as string).getTime())
    .filter((time) => !Number.isNaN(time));
  return ends.length > 0 ? new Date(Math.max(...ends)) : null;
}

/** Takes one of this month's free Countdowns in the database, once per employer and role. */
export async function claimCountdown(userId: string, key: string, limit: number): Promise<ClaimStatus> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new BillingError("Not available right now.", 503, "billing_unconfigured");
  const { data, error } = await admin.rpc("claim_countdown", { p_user: userId, p_key: key, p_limit: limit });
  if (error) throw error;
  return data === "claimed" || data === "already" ? data : "limit";
}

/**
 * True only when the switch is on and the Phase 4 tables exist, so nothing is locked or sold
 * before the SQL has been run.
 */
export const paywallActive = cache(async (): Promise<boolean> => {
  if (!countdownPaywallEnabled()) return false;
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  // Not a HEAD request: a missing table then comes back with an error to recognise.
  const { error } = await admin.from("countdowns").select("user_id").limit(1);
  if (error) {
    if (!isMissingRelationError(error)) logRouteError("billing/paywall", error);
    return false;
  }
  return true;
});
