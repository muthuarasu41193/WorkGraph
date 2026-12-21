/**
 * Company Sprint: a one-time payment that opens one company for 30 days. Pure; the database is injected.
 *
 * The company travels in payments.plan_id ("sprint_30:<slug>"), so access is read straight from paid
 * payment rows: it ends when granted_until passes, and a refund (status "refunded") ends it at once.
 * A Sprint never changes the profile's plan, so it opens nothing outside its company.
 */
import { BillingError } from "./errors";
import { extendExpiry, type PaymentRecord } from "./grant";
import { chargeBreakdown } from "./inr";

export const SPRINT_DAYS = 30;
export const SPRINT_PRICE_INR = 299;
export const SPRINT_CHARGE = chargeBreakdown(SPRINT_PRICE_INR * 100);

const PREFIX = "sprint_30:";
export const COMPANY_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function sprintPlanId(companySlug: string): string {
  return `${PREFIX}${companySlug}`;
}

/** The company a payments.plan_id opens, or null when the row is not a Sprint. */
export function parseSprintSlug(planId: string): string | null {
  if (!planId.startsWith(PREFIX)) return null;
  const slug = planId.slice(PREFIX.length);
  return COMPANY_SLUG_PATTERN.test(slug) ? slug : null;
}

export function isSprintPlanId(planId: string): boolean {
  return parseSprintSlug(planId) !== null;
}

export type SprintPayment = { planId: string; status: string; grantedUntil: string | null };
export type ActiveSprint = { companySlug: string; until: string };

/** Paid, unexpired Sprints, one per company with the latest end date. */
export function activeSprints(payments: readonly SprintPayment[], now: Date): ActiveSprint[] {
  const latest = new Map<string, string>();
  for (const payment of payments) {
    const slug = parseSprintSlug(payment.planId);
    if (!slug || payment.status !== "paid" || !payment.grantedUntil) continue;
    if (!(new Date(payment.grantedUntil).getTime() > now.getTime())) continue;
    const current = latest.get(slug);
    if (!current || new Date(current) < new Date(payment.grantedUntil)) latest.set(slug, payment.grantedUntil);
  }
  return [...latest].map(([companySlug, until]) => ({ companySlug, until }));
}

export type SprintGrantDeps = {
  now?: Date;
  findByOrderId: (orderId: string) => Promise<PaymentRecord | null>;
  findByPaymentId: (paymentId: string) => Promise<PaymentRecord | null>;
  claimCreated: (paymentRowId: string, providerPaymentId: string, grantedUntil: string) => Promise<PaymentRecord | null>;
  /** Latest end date of this person's paid Sprints for this plan id. */
  readSprintExpiry: (userId: string, planId: string) => Promise<Date | null>;
};

export type SprintGrantResult = {
  kind: "sprint";
  companySlug: string;
  grantedUntil: string;
  applied: boolean;
};

/** Apply one verified Razorpay payment once. A repeat returns the same end date. */
export async function grantSprint(
  input: { providerOrderId: string; providerPaymentId: string; expectedUserId?: string },
  deps: SprintGrantDeps,
): Promise<SprintGrantResult> {
  const payment = await deps.findByOrderId(input.providerOrderId);
  if (!payment) throw new BillingError("Payment not found.", 404, "payment_not_found");
  if (input.expectedUserId && payment.userId !== input.expectedUserId) {
    throw new BillingError("This payment does not belong to your account.", 403, "payment_forbidden");
  }
  if (!payment.userId) throw new BillingError("Payment is not linked to an account.", 409, "payment_unlinked");
  const companySlug = parseSprintSlug(payment.planId);
  if (!companySlug || payment.amountPaise !== SPRINT_CHARGE.totalPaise || payment.currency !== "INR") {
    throw new BillingError("Payment amount does not match the plan.", 409, "amount_mismatch");
  }
  if (payment.status === "refunded") {
    throw new BillingError("This payment was refunded.", 409, "payment_refunded");
  }

  const done = (grantedUntil: string, applied: boolean): SprintGrantResult => ({
    kind: "sprint",
    companySlug,
    grantedUntil,
    applied,
  });
  if (payment.status === "paid" && payment.grantedUntil) return done(payment.grantedUntil, false);

  const existing = await deps.findByPaymentId(input.providerPaymentId);
  if (existing) {
    if (existing.id === payment.id && existing.status === "paid" && existing.grantedUntil) {
      return done(existing.grantedUntil, false);
    }
    throw new BillingError("Could not record the payment.", 409, "grant_failed");
  }

  const current = await deps.readSprintExpiry(payment.userId, payment.planId);
  const grantedUntil = extendExpiry(current, deps.now ?? new Date(), SPRINT_DAYS).toISOString();
  const claimed = await deps.claimCreated(payment.id, input.providerPaymentId, grantedUntil);
  if (claimed) return done(grantedUntil, true);

  const again = await deps.findByOrderId(input.providerOrderId);
  if (again?.status === "paid" && again.grantedUntil) return done(again.grantedUntil, false);
  throw new BillingError("Could not record the payment.", 409, "grant_failed");
}
