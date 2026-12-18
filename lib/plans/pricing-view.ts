/** Builds the pricing page data from the plan catalog. Server-only. */
import { listBuyablePasses } from "@/lib/billing/plan-source";

import { readCatalog } from "./catalog";
import { fallbackCatalog } from "./fallback";
import type { PricingView } from "./pricing-types";
import type { Catalog } from "./types";

function limitOf(catalog: Catalog, planKey: string, feature: string): number {
  const row = catalog.limits.find((item) => item.planKey === planKey && item.featureKey === feature && item.period === "month");
  return row ? row.limit : 0;
}

export function buildPricingView(catalog: Catalog): PricingView {
  const free = catalog.plans.find((plan) => plan.tier === "free" && plan.visible);
  const pro = catalog.plans.find((plan) => plan.tier === "pro" && plan.visible);
  return {
    free: free
      ? {
          name: free.name,
          description: free.description,
          coverLettersPerMonth: limitOf(catalog, free.key, "cover_letter"),
          tailoringPerMonth: limitOf(catalog, free.key, "tailoring"),
        }
      : null,
    passes: listBuyablePasses(catalog).map((plan) => ({
      id: plan.id,
      label: plan.label,
      days: plan.days,
      basePaise: plan.basePaise,
      gstPaise: plan.gstPaise,
      amountPaise: plan.amountPaise,
      coverLettersPerMonth: limitOf(catalog, plan.id, "cover_letter"),
      tailoringPerMonth: limitOf(catalog, plan.id, "tailoring"),
    })),
    pro: pro ? { name: pro.name, coverLettersPerMonth: limitOf(catalog, pro.key, "cover_letter") } : null,
  };
}

/** Plans from the database, or the built-in ones when the tables are missing or cannot be read. */
export async function getPricingView(read: () => ReturnType<typeof readCatalog> = readCatalog): Promise<PricingView> {
  try {
    const result = await read();
    if (result.kind === "ok") return buildPricingView(result.value);
  } catch {
    // fall through to the built-in plans
  }
  return buildPricingView(fallbackCatalog());
}
