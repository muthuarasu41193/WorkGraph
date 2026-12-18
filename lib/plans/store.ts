/** Server-only reads of the plan tables through the service-role client. */
import type { Read } from "@/lib/access/db";
import { isMissingColumnError, isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import type { LimitPeriod, PlanLimitRow, PlanRecord, PlanTier } from "./types";

export type PlanTables = { plans: PlanRecord[]; limits: PlanLimitRow[] };

export interface PlanStore {
  readTables(): Promise<Read<PlanTables>>;
}

type Row = Record<string, unknown>;

const TIERS = new Set<string>(["free", "premium", "pro"]);
const PERIODS = new Set<string>(["month", "day", "none"]);

const int = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) ? value : null;

export function parsePlanRow(row: Row): PlanRecord | null {
  const priceInr = int(row.price_inr);
  if (typeof row.key !== "string" || typeof row.name !== "string" || priceInr === null) return null;
  if (typeof row.tier !== "string" || !TIERS.has(row.tier)) return null;
  const previous = Array.isArray(row.previous_amounts_paise)
    ? row.previous_amounts_paise.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0)
    : [];
  return {
    key: row.key,
    name: row.name,
    description: typeof row.description === "string" ? row.description : "",
    tier: row.tier as PlanTier,
    priceInr,
    durationDays: int(row.duration_days),
    visible: row.visible === true,
    active: row.active === true,
    sort: int(row.sort) ?? 0,
    previousAmountsPaise: previous,
  };
}

export function parseLimitRow(row: Row): PlanLimitRow | null {
  const limit = int(row.limit_value);
  if (typeof row.plan_key !== "string" || typeof row.feature_key !== "string" || limit === null) return null;
  if (typeof row.period !== "string" || !PERIODS.has(row.period)) return null;
  return { planKey: row.plan_key, featureKey: row.feature_key, limit, period: row.period as LimitPeriod };
}

export const PLAN_COLUMNS =
  "key, name, description, tier, price_inr, duration_days, visible, active, sort, previous_amounts_paise";
export const LIMIT_COLUMNS = "plan_key, feature_key, limit_value, period";

export const supabasePlanStore: PlanStore = {
  async readTables() {
    const admin = createSupabaseAdminClient();
    if (!admin) return { kind: "missing" };
    try {
      const [plans, limits] = await Promise.all([
        admin.from("plans").select(PLAN_COLUMNS).order("sort", { ascending: true }).limit(200),
        admin.from("plan_features").select(LIMIT_COLUMNS).limit(2000),
      ]);
      for (const error of [plans.error, limits.error]) {
        if (!error) continue;
        // Until the price_inr column exists, the built-in rupee prices apply.
        if (isMissingRelationError(error) || isMissingColumnError(error)) return { kind: "missing" };
        logRouteError("plans/read", error);
        return { kind: "error" };
      }
      return {
        kind: "ok",
        value: {
          plans: ((plans.data ?? []) as Row[]).flatMap((row) => parsePlanRow(row) ?? []),
          limits: ((limits.data ?? []) as Row[]).flatMap((row) => parseLimitRow(row) ?? []),
        },
      };
    } catch (error) {
      if (isMissingRelationError(error) || isMissingColumnError(error)) return { kind: "missing" };
      logRouteError("plans/read", error);
      return { kind: "error" };
    }
  },
};
