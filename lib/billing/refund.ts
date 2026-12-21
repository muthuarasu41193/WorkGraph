/**
 * Refund bookkeeping for Razorpay payments. Logic only; the database is injected.
 *
 * Rules (kept simple on purpose):
 * - A full refund of a Pass payment that was applied removes only that payment's plan days from the
 *   profile expiry. The expiry never goes below now, never below the unused days of the user's other
 *   paid Passes, and never moves later. Complimentary access (access_grants) is never read or changed.
 * - A partial refund is recorded (amount and time) and removes no days.
 * - A refund that arrives before the payment was captured marks the payment refunded without ever
 *   granting days; a later capture event is then refused (payment_refunded).
 * - Vault payments only get their payment status recorded. Vault refund semantics are not touched.
 */
import type { PaymentRecord } from "./grant";
import type { PlanResolution } from "./plan-source";
import { isSprintPlanId } from "./sprint";
import { isVaultPlanId } from "./vault-plan";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_EXPIRY_ATTEMPTS = 3;

export type RefundPayment = PaymentRecord & {
  refundedAt: string | null;
  refundAmountPaise: number | null;
};

export type PaidCoverage = { planId: string; grantedUntil: string | null };

export type RefundUpdate = {
  rowId: string;
  /** The update only applies while the row still has this status. */
  expectStatus: PaymentRecord["status"];
  status: PaymentRecord["status"];
  refundAmountPaise: number;
  refundedAt: string;
  providerPaymentId: string | null;
};

export type RefundDeps = {
  now?: Date;
  findTarget: (providerPaymentId: string, providerOrderId: string | null) => Promise<RefundPayment | null>;
  /** Conditional update. Null when the row no longer had `expectStatus`. */
  updateRefund: (update: RefundUpdate) => Promise<RefundPayment | null>;
  /** Put back what updateRefund changed (used when removing days fails). */
  revertRefund: (before: RefundPayment, after: RefundPayment) => Promise<void>;
  listOtherPaid: (userId: string, excludeRowId: string) => Promise<PaidCoverage[]>;
  readExpiry: (userId: string) => Promise<Date | null>;
  /** Lower the expiry only while it still equals `expected`. False when it changed meanwhile. */
  lowerExpiry: (userId: string, expected: Date, next: Date) => Promise<boolean>;
  resolvePlan: (planId: string) => Promise<PlanResolution>;
};

export type RefundInput = {
  providerPaymentId: string;
  providerOrderId: string | null;
  /** Amount of this refund in paise. */
  amountPaise: number;
  /** Total refunded on the payment so far, when Razorpay sends it. */
  cumulativePaise: number | null;
};

export type RefundOutcome =
  | { kind: "not_found" }
  | { kind: "ignored" }
  | { kind: "partial" }
  | { kind: "already_refunded" }
  | { kind: "full"; daysRemoved: boolean; reason: "not_a_pass" | "not_applied" | "plan_unknown" | "no_expiry" | "lowered" | "unchanged" };

export class RefundConflictError extends Error {
  constructor() {
    super("refund_conflict");
    this.name = "RefundConflictError";
  }
}

/** Earliest the expiry may fall to: now plus the unused days of the other paid Passes. */
export async function otherCoverageFloor(
  others: readonly PaidCoverage[],
  now: Date,
  resolvePlan: RefundDeps["resolvePlan"],
): Promise<Date> {
  let unusedMs = 0;
  for (const other of others) {
    if (!other.grantedUntil) continue;
    const resolved = await resolvePlan(other.planId);
    if (resolved.kind !== "ok") continue;
    const remaining = Math.max(0, new Date(other.grantedUntil).getTime() - now.getTime());
    if (Number.isNaN(remaining)) continue;
    unusedMs += Math.min(resolved.plan.days * DAY_MS, remaining);
  }
  return new Date(now.getTime() + unusedMs);
}

async function lowerExpiryForRefund(
  row: RefundPayment,
  days: number,
  deps: RefundDeps,
  now: Date,
): Promise<"lowered" | "unchanged" | "no_expiry"> {
  if (!row.userId) return "no_expiry";
  for (let attempt = 0; attempt < MAX_EXPIRY_ATTEMPTS; attempt += 1) {
    const current = await deps.readExpiry(row.userId);
    if (!current) return "no_expiry";
    if (current.getTime() <= now.getTime()) return "unchanged";
    const others = await deps.listOtherPaid(row.userId, row.id);
    const floor = await otherCoverageFloor(others, now, deps.resolvePlan);
    const reduced = current.getTime() - days * DAY_MS;
    const target = Math.min(current.getTime(), Math.max(now.getTime(), reduced, floor.getTime()));
    if (target >= current.getTime()) return "unchanged";
    if (await deps.lowerExpiry(row.userId, current, new Date(target))) return "lowered";
  }
  throw new RefundConflictError();
}

export async function applyRefund(input: RefundInput, deps: RefundDeps): Promise<RefundOutcome> {
  const now = deps.now ?? new Date();
  const row = await deps.findTarget(input.providerPaymentId, input.providerOrderId);
  if (!row) return { kind: "not_found" };

  const previous = row.refundAmountPaise ?? 0;
  const reported = input.cumulativePaise ?? previous + input.amountPaise;
  const total = Math.min(row.amountPaise, Math.max(previous, reported));
  if (!Number.isFinite(total) || total <= 0) return { kind: "ignored" };
  const full = total >= row.amountPaise;
  const refundedAt = row.refundedAt ?? now.toISOString();
  const providerPaymentId = row.providerPaymentId ? null : input.providerPaymentId;

  if (row.status === "refunded") {
    if (total > previous) {
      await deps.updateRefund({ rowId: row.id, expectStatus: "refunded", status: "refunded", refundAmountPaise: total, refundedAt, providerPaymentId: null });
    }
    return { kind: "already_refunded" };
  }

  if (!full) {
    const updated = await deps.updateRefund({ rowId: row.id, expectStatus: row.status, status: row.status, refundAmountPaise: total, refundedAt, providerPaymentId });
    if (!updated) throw new RefundConflictError();
    return { kind: "partial" };
  }

  const wasApplied = row.status === "paid";
  const after = await deps.updateRefund({ rowId: row.id, expectStatus: row.status, status: "refunded", refundAmountPaise: total, refundedAt, providerPaymentId });
  if (!after) throw new RefundConflictError();

  if (isVaultPlanId(row.planId) || isSprintPlanId(row.planId)) return { kind: "full", daysRemoved: false, reason: "not_a_pass" };
  if (!wasApplied) return { kind: "full", daysRemoved: false, reason: "not_applied" };

  const plan = await deps.resolvePlan(row.planId);
  if (plan.kind !== "ok") return { kind: "full", daysRemoved: false, reason: "plan_unknown" };
  try {
    const result = await lowerExpiryForRefund(row, plan.plan.days, deps, now);
    return { kind: "full", daysRemoved: result === "lowered", reason: result };
  } catch (error) {
    try {
      await deps.revertRefund(row, after);
    } catch {
      // The webhook answers 500 and the provider retries; nothing more can be done here.
    }
    throw error;
  }
}
