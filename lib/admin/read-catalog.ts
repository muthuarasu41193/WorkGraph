/** Server-only reads for the plans and features admin pages. */
import { fallbackLimits, fallbackPlans } from "@/lib/plans/fallback";
import { LIMIT_COLUMNS, parseLimitRow, parsePlanRow, PLAN_COLUMNS } from "@/lib/plans/store";
import type { PlanLimitRow, PlanRecord } from "@/lib/plans/types";
import { PAID_FEATURES } from "@/lib/subscription/features";

import type { FeatureRecord } from "./catalog-store";
import type { Result } from "./store";
import { failureOf, run } from "./store-supabase";

type Row = Record<string, unknown>;

export function readPlanTables(): Promise<Result<{ plans: PlanRecord[]; limits: PlanLimitRow[] }>> {
  return run("plans-list", async (admin) => {
    const [plans, limits] = await Promise.all([
      admin.from("plans").select(PLAN_COLUMNS).order("sort", { ascending: true }).limit(200),
      admin.from("plan_features").select(LIMIT_COLUMNS).limit(2000),
    ]);
    const error = plans.error ?? limits.error;
    if (error) return failureOf("plans-list", error);
    return {
      kind: "ok",
      value: {
        plans: ((plans.data ?? []) as Row[]).flatMap((row) => parsePlanRow(row) ?? []),
        limits: ((limits.data ?? []) as Row[]).flatMap((row) => parseLimitRow(row) ?? []),
      },
    };
  });
}

export function readFeatureRows(): Promise<Result<FeatureRecord[]>> {
  return run("features-list", async (admin) => {
    const { data, error } = await admin
      .from("features")
      .select("key, name, description, enabled, ai_credit_cost")
      .order("key", { ascending: true })
      .limit(500);
    if (error) return failureOf("features-list", error);
    return {
      kind: "ok",
      value: ((data ?? []) as Row[]).map((row) => ({
        key: String(row.key),
        name: String(row.name),
        description: typeof row.description === "string" ? row.description : "",
        enabled: row.enabled !== false,
        aiCreditCost: typeof row.ai_credit_cost === "number" ? row.ai_credit_cost : 0,
      })),
    };
  });
}

/** What the screens show while the plan tables are missing: the values the code uses. */
export const builtInPlanView = () => ({ plans: fallbackPlans(), limits: fallbackLimits() });

/** Feature keys the code calls canUse for. A key with no catalog row is flagged on the page. */
export const KEYS_IN_CODE: readonly string[] = PAID_FEATURES;
