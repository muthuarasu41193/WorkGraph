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
  /** Amount charged in the smallest unit of `currency` (US cents). */
  amountPaise: number;
  /** Earlier charge amounts (mostly rupees, in paise) that open orders may still carry. */
  legacyAmountsPaise: readonly number[];
  currency: "USD";
  days: number;
  tier: "premium";
};

export const PASS_PLANS: Record<PassPlanId, PassPlan> = {
  pass_30: {
    id: "pass_30",
    label: "WorkGraph Pass, 30 days",
    usdCents: 399,
    amountPaise: 399,
    legacyAmountsPaise: [29900, usdToPaise(3.99)],
    currency: "USD",
    days: 30,
    tier: "premium",
  },
  pass_90: {
    id: "pass_90",
    label: "WorkGraph Pass, 90 days",
    usdCents: 899,
    amountPaise: 899,
    legacyAmountsPaise: [69900, usdToPaise(8.99)],
    currency: "USD",
    days: 90,
    tier: "premium",
  },
};

/** Neutral, true wording shown beside the price. It makes no statement about tax. */
export const PASS_PRICE_NOTE = "Prices are shown and charged in US dollars.";

/**
 * The founder's tax decision (December 2026): prices include applicable taxes.
 * Allowed values: "incl. of applicable taxes" or "+ GST". Empty means no tax statement is shown.
 */
export const PASS_TAX_STATEMENT = "incl. of applicable taxes";

/** The line shown beside the price: the neutral note, joined to the tax statement when one is set. */
export function passPriceNote(): string {
  if (!PASS_TAX_STATEMENT) return PASS_PRICE_NOTE;
  return `${PASS_PRICE_NOTE.replace(/\.$/, "")}, ${PASS_TAX_STATEMENT}.`;
}

export function isPassPlanId(value: string): value is PassPlanId {
  return (PASS_PLAN_IDS as readonly string[]).includes(value);
}

/**
 * True for the current dollar charge, or for an amount this server issued before a price change
 * or before checkout moved from rupees to dollars (those orders carry currency INR).
 */
export function isAcceptedPassAmount(plan: PassPlan, amountPaise: number, currency: string = plan.currency): boolean {
  if (currency === plan.currency && amountPaise === plan.amountPaise) return true;
  if (currency !== plan.currency && currency !== "INR") return false;
  return plan.legacyAmountsPaise.includes(amountPaise);
}

export function getPlan(planId: string): PassPlan | null {
  return isPassPlanId(planId) ? PASS_PLANS[planId] : null;
}
