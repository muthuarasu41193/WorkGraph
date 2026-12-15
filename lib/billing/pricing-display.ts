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

const NUMBER_WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** "Save $2.98 vs three 30-day Passes" data: the longer Pass against repeating the shorter one. */
export function repeatSavings(
  shorter: { days: number; usdCents: number },
  longer: { days: number; usdCents: number },
): { cents: number; timesLabel: string } | null {
  if (shorter.days < 1 || longer.days <= shorter.days || longer.days % shorter.days !== 0) return null;
  const times = longer.days / shorter.days;
  const cents = shorter.usdCents * times - longer.usdCents;
  if (cents <= 0) return null;
  return { cents, timesLabel: NUMBER_WORDS[times] || String(times) };
}
