/**
 * Client-safe seeker pricing display helpers.
 * Prices are shown in US dollars; see ./usd for the rupee charge.
 */

import type { PassPlanId } from "@/lib/billing/plans";

export type SeekerBillingPeriod = "monthly" | "annual";

/** Maps the monthly/annual toggle to the Pass lengths we actually sell today. */
export function passPlanIdForPeriod(period: SeekerBillingPeriod): PassPlanId {
  return period === "annual" ? "pass_90" : "pass_30";
}

/** Savings of the 90-day Pass vs buying three 30-day Passes, in the unit given. */
export function pass90Savings(pass30Price: number, pass90Price: number): number {
  return Math.max(0, pass30Price * 3 - pass90Price);
}
