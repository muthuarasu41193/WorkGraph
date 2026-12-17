/**
 * Client-safe seeker pricing display helpers.
 * Prices are listed in rupees before GST; see ./inr for the charge.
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

/** "Save ₹498 vs three 30-day Passes" data: the longer Pass against repeating the shorter one. */
export function repeatSavings(
  shorter: { days: number; basePaise: number },
  longer: { days: number; basePaise: number },
): { paise: number; timesLabel: string } | null {
  if (shorter.days < 1 || longer.days <= shorter.days || longer.days % shorter.days !== 0) return null;
  const times = longer.days / shorter.days;
  const paise = shorter.basePaise * times - longer.basePaise;
  if (paise <= 0) return null;
  return { paise, timesLabel: NUMBER_WORDS[times] || String(times) };
}
