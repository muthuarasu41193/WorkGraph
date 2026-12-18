/**
 * Server-side WorkGraph Pass catalog.
 * Checkout never trusts an amount from the browser. Order creation reads this file.
 */

import { chargeBreakdown } from "./inr";

export const PASS_PLAN_IDS = ["pass_30", "pass_90"] as const;

export type PassPlanId = (typeof PASS_PLAN_IDS)[number];

export type PassPlan = {
  /** A built-in id (pass_30, pass_90) or the key of a plan an admin created. */
  id: string;
  label: string;
  /** Listed price in paise, before GST. */
  basePaise: number;
  /** GST added at checkout, in paise. */
  gstPaise: number;
  /** What Razorpay charges, in paise: the listed price plus GST. */
  amountPaise: number;
  /** Earlier rupee amounts (paise) that open orders may still carry. */
  legacyAmountsPaise: readonly number[];
  /** US cents charged while checkout briefly ran in dollars (December 2026). Open orders still verify. */
  legacyUsdCents: readonly number[];
  currency: "INR";
  days: number;
  tier: "premium";
};

/** Rupee charges from before checkout moved to dollars, and what dollar prices converted to. */
const EARLIER_RUPEE_PAISE = { pass_30: [29900, 37900], pass_90: [69900, 85400] } as const;
const EARLIER_USD_CENTS = { pass_30: [399], pass_90: [899] } as const;

function builtInPass(id: PassPlanId, label: string, listedRupees: number, days: number): PassPlan {
  const { basePaise, gstPaise, totalPaise } = chargeBreakdown(listedRupees * 100);
  return {
    id,
    label,
    basePaise,
    gstPaise,
    amountPaise: totalPaise,
    legacyAmountsPaise: EARLIER_RUPEE_PAISE[id],
    legacyUsdCents: EARLIER_USD_CENTS[id],
    currency: "INR",
    days,
    tier: "premium",
  };
}

export const PASS_PLANS: Record<PassPlanId, PassPlan> = {
  pass_30: builtInPass("pass_30", "WorkGraph Pass, 30 days", 499, 30),
  pass_90: builtInPass("pass_90", "WorkGraph Pass, 90 days", 999, 90),
};

/** The cheapest Pass that can be sold, in rupees before GST (Razorpay needs a real amount). */
export const MIN_PASS_PRICE_INR = 50;

/** The line shown beside the price. Prices are listed before GST, which is added at checkout. */
export const PASS_PRICE_NOTE = "Prices are in Indian rupees (INR), plus 18% GST added at checkout.";

export function passPriceNote(): string {
  return PASS_PRICE_NOTE;
}

export function isPassPlanId(value: string): value is PassPlanId {
  return (PASS_PLAN_IDS as readonly string[]).includes(value);
}

/**
 * True for the current rupee charge (price plus GST), or for an amount this server issued before
 * a price change. Orders opened while checkout ran in dollars carry currency USD.
 */
export function isAcceptedPassAmount(plan: PassPlan, amountPaise: number, currency: string = plan.currency): boolean {
  if (currency === "USD") return plan.legacyUsdCents.includes(amountPaise);
  if (currency !== plan.currency) return false;
  return amountPaise === plan.amountPaise || plan.legacyAmountsPaise.includes(amountPaise);
}

export function getPlan(planId: string): PassPlan | null {
  return isPassPlanId(planId) ? PASS_PLANS[planId] : null;
}
