/**
 * Server-side WorkGraph Pass catalog.
 * Checkout never trusts an amount from the browser. Order creation reads this file.
 */

import { usdToPaise } from "./usd";

export const PASS_PLAN_IDS = ["pass_30", "pass_90"] as const;

export type PassPlanId = (typeof PASS_PLAN_IDS)[number];

export type PassPlan = {
  /** A built-in id (pass_30, pass_90) or the key of a plan an admin created. */
  id: string;
  label: string;
  /** Price shown to people, in US cents. */
  usdCents: number;
  /** Rupee amount Razorpay charges, converted from usdCents. */
  amountPaise: number;
  /** Earlier charge amounts that orders may still carry. */
  legacyAmountsPaise: readonly number[];
  currency: "INR";
  days: number;
  tier: "premium";
};

export const PASS_PLANS: Record<PassPlanId, PassPlan> = {
  pass_30: {
    id: "pass_30",
    label: "WorkGraph Pass, 30 days",
    usdCents: 399,
    amountPaise: usdToPaise(3.99),
    legacyAmountsPaise: [29900],
    currency: "INR",
    days: 30,
    tier: "premium",
  },
  pass_90: {
    id: "pass_90",
    label: "WorkGraph Pass, 90 days",
    usdCents: 899,
    amountPaise: usdToPaise(8.99),
    legacyAmountsPaise: [69900],
    currency: "INR",
    days: 90,
    tier: "premium",
  },
};

/**
 * TODO(founder): Confirm the tax line before taking live payments.
 * Replace PASS_TAX_WORDING_TODO with exactly one of these strings:
 * "incl. of applicable taxes"
 * "+ GST"
 */
export const PASS_TAX_WORDING_TODO =
  'TODO: confirm tax wording — "incl. of applicable taxes" or "+ GST"';

export function isPassPlanId(value: string): value is PassPlanId {
  return (PASS_PLAN_IDS as readonly string[]).includes(value);
}

/** True for the current charge or one this server issued before a price change. */
export function isAcceptedPassAmount(plan: PassPlan, amountPaise: number): boolean {
  return amountPaise === plan.amountPaise || plan.legacyAmountsPaise.includes(amountPaise);
}

export function getPlan(planId: string): PassPlan | null {
  return isPassPlanId(planId) ? PASS_PLANS[planId] : null;
}
