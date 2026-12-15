/** Turns the catalog into the monthly caps decideAccess needs. Pure. */
import { builtInPaidLimit, freeMonthlyLimit } from "@/lib/access/limits";
import type { PaidFeature } from "@/lib/subscription/features";

import type { Catalog } from "./types";

export type FeatureLimits = { free: number; paid: { premium: number; pro: number } };

/** -1 beats everything (unlimited); otherwise the most generous cap. */
function mostGenerous(values: readonly number[]): number {
  return values.includes(-1) ? -1 : Math.max(...values);
}

export function limitsForFeature(catalog: Catalog, feature: PaidFeature): FeatureLimits {
  const monthly = catalog.limits.filter((row) => row.featureKey === feature && row.period === "month");
  const tierOf = new Map(catalog.plans.map((plan) => [plan.key, plan.tier] as const));
  const valuesFor = (tier: "free" | "premium" | "pro") =>
    monthly.filter((row) => tierOf.get(row.planKey) === tier).map((row) => row.limit);

  const free = valuesFor("free");
  const premium = valuesFor("premium");
  const pro = valuesFor("pro");
  return {
    // A plan with no row for this feature keeps the built-in value (0 for an unknown feature, so it fails closed).
    free: free.length ? free[0] : freeMonthlyLimit(feature),
    paid: {
      premium: premium.length ? mostGenerous(premium) : builtInPaidLimit(feature, "premium"),
      pro: pro.length ? mostGenerous(pro) : builtInPaidLimit(feature, "pro"),
    },
  };
}
