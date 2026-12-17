/**
 * Where checkout and payment verification get a Pass from: the plan table, or the built-in
 * catalog while that table does not exist. Server-only. The browser only ever names a plan key.
 */
import type { Read } from "@/lib/access/db";
import { chargeBreakdownFromRupees } from "./inr";
import { readCatalog } from "@/lib/plans/catalog";
import type { Catalog, PlanRecord } from "@/lib/plans/types";

import { getPlan, MIN_PASS_PRICE_INR, type PassPlan } from "./plans";

export type PlanResolution =
  | { kind: "ok"; plan: PassPlan }
  | { kind: "unknown" }
  | { kind: "unavailable" };

export type PlanPurpose = "order" | "grant";

/** Orders only for a visible-or-hidden Pass that is switched on, priced and has a length. */
function isPurchasable(plan: PlanRecord): boolean {
  return plan.tier === "premium" && plan.active && plan.priceInr >= MIN_PASS_PRICE_INR && (plan.durationDays ?? 0) > 0;
}

export function toPassPlan(plan: PlanRecord): PassPlan | null {
  if (plan.tier !== "premium" || !plan.durationDays || plan.durationDays < 1) return null;
  const builtIn = getPlan(plan.key);
  // Older amounts stay accepted: edits made in the panel, plus the built-in price and its history.
  const earlier = new Set([...plan.previousAmountsPaise, ...(builtIn ? [builtIn.amountPaise, ...builtIn.legacyAmountsPaise] : [])]);
  const { basePaise, gstPaise, totalPaise } = chargeBreakdownFromRupees(plan.priceInr);
  earlier.delete(totalPaise);
  return {
    id: plan.key,
    label: plan.name,
    basePaise,
    gstPaise,
    amountPaise: totalPaise,
    legacyAmountsPaise: [...earlier],
    legacyUsdCents: builtIn?.legacyUsdCents ?? [],
    currency: "INR",
    days: plan.durationDays,
    tier: "premium",
  };
}

export function resolveFromCatalog(catalog: Catalog, planId: string, purpose: PlanPurpose): PlanResolution {
  if (catalog.source === "constants") {
    const plan = getPlan(planId);
    return plan ? { kind: "ok", plan } : { kind: "unknown" };
  }
  const row = catalog.plans.find((candidate) => candidate.key === planId);
  if (row) {
    if (purpose === "order" && !isPurchasable(row)) return { kind: "unknown" };
    const plan = toPassPlan(row);
    return plan ? { kind: "ok", plan } : { kind: "unknown" };
  }
  // A payment that already happened is never refused because a row is gone.
  const builtIn = purpose === "grant" ? getPlan(planId) : null;
  return builtIn ? { kind: "ok", plan: builtIn } : { kind: "unknown" };
}

export async function resolvePassPlan(
  planId: string,
  purpose: PlanPurpose,
  read: () => Promise<Read<Catalog>> = readCatalog,
): Promise<PlanResolution> {
  let result: Read<Catalog>;
  try {
    result = await read();
  } catch {
    return { kind: "unavailable" };
  }
  if (result.kind !== "ok") return { kind: "unavailable" };
  return resolveFromCatalog(result.value, planId, purpose);
}

/** Pass plans shown to buyers: visible and on, shortest first. */
export function listBuyablePasses(catalog: Catalog): PassPlan[] {
  return catalog.plans
    .filter((plan) => plan.visible && isPurchasable(plan))
    .sort((a, b) => (a.durationDays ?? 0) - (b.durationDays ?? 0) || a.sort - b.sort)
    .flatMap((plan) => toPassPlan(plan) ?? []);
}
