/** The built-in catalog, used when the plan tables do not exist yet. Mirrors the SQL seed. */
import { builtInPaidLimit, freeMonthlyLimit } from "@/lib/access/limits";
import { chargeBreakdownFromRupees } from "@/lib/billing/inr";
import { PASS_PLANS } from "@/lib/billing/plans";
import { PAID_FEATURES } from "@/lib/subscription/features";

import type { Catalog, PlanLimitRow, PlanRecord } from "./types";

const FREE_DESCRIPTION = "Enough to search, track, and try the AI tools without a card.";
const PRO_DESCRIPTION = "A profile flag for people who need longer access. Not sold here.";

function passPlan(id: "pass_30" | "pass_90", sort: number): PlanRecord {
  const plan = PASS_PLANS[id];
  return {
    key: plan.id,
    name: plan.label,
    description: `${plan.days}-day Pass, paid once.`,
    tier: "premium",
    priceInr: plan.basePaise / 100,
    durationDays: plan.days,
    visible: true,
    active: true,
    sort,
    previousAmountsPaise: [...plan.legacyAmountsPaise],
  };
}

export function fallbackPlans(): PlanRecord[] {
  return [
    { key: "free", name: "Free", description: FREE_DESCRIPTION, tier: "free", priceInr: 0, durationDays: null, visible: true, active: false, sort: 0, previousAmountsPaise: [] },
    passPlan("pass_30", 10),
    passPlan("pass_90", 20),
    { key: "pro", name: "Pro", description: PRO_DESCRIPTION, tier: "pro", priceInr: 0, durationDays: null, visible: true, active: false, sort: 30, previousAmountsPaise: [] },
  ];
}

export function fallbackLimits(): PlanLimitRow[] {
  const rows: PlanLimitRow[] = [];
  for (const feature of PAID_FEATURES) {
    rows.push({ planKey: "free", featureKey: feature, limit: freeMonthlyLimit(feature), period: "month" });
    for (const [planKey, tier] of [["pass_30", "premium"], ["pass_90", "premium"], ["pro", "pro"]] as const) {
      rows.push({ planKey, featureKey: feature, limit: builtInPaidLimit(feature, tier), period: "month" });
    }
  }
  return rows;
}

export function fallbackCatalog(): Catalog {
  return { source: "constants", plans: fallbackPlans(), limits: fallbackLimits() };
}

/** Paise Razorpay charges for a plan listed at this many rupees: the price plus GST. */
export function chargeForPrice(priceInr: number): number {
  return chargeBreakdownFromRupees(priceInr).totalPaise;
}
