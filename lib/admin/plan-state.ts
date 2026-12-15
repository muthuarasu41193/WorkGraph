/** Plan state shown for a user. Complimentary access is a plan grant, never a payment. */
export type PlanState = "paid" | "complimentary" | "expired" | "free";

export function derivePlanState(input: {
  tier: string | null;
  expiresAt: string | null;
  hasComplimentary: boolean;
  now: Date;
}): PlanState {
  const paidTier = input.tier === "premium" || input.tier === "pro";
  if (paidTier) {
    const expires = input.expiresAt ? new Date(input.expiresAt).getTime() : null;
    if (expires === null || (!Number.isNaN(expires) && expires > input.now.getTime())) return "paid";
  }
  if (input.hasComplimentary) return "complimentary";
  return paidTier ? "expired" : "free";
}

export const PLAN_STATES: readonly PlanState[] = ["paid", "complimentary", "expired", "free"];
