/** Service-role implementation of the catalog store. Server-only. */
import { parsePlanRow, PLAN_COLUMNS } from "@/lib/plans/store";

import type { CatalogStore, FeatureRecord } from "./catalog-store";
import { failureOf, run, supabaseAdminStore } from "./store-supabase";

const now = () => new Date().toISOString();

export const supabaseCatalogStore: CatalogStore = {
  insertAudit: (entry) => supabaseAdminStore.insertAudit(entry),

  readPlan: (key) =>
    run("plan-read", async (admin) => {
      const { data, error } = await admin.from("plans").select(PLAN_COLUMNS).eq("key", key).maybeSingle();
      if (error) return failureOf("plan-read", error);
      return { kind: "ok", value: data ? parsePlanRow(data as Record<string, unknown>) : null };
    }),

  insertPlan: (plan, actorId) =>
    run("plan-insert", async (admin) => {
      const { error } = await admin.from("plans").insert({
        key: plan.key,
        name: plan.name,
        description: plan.description,
        tier: plan.tier,
        price_usd_cents: plan.priceUsdCents,
        duration_days: plan.durationDays,
        visible: plan.visible,
        active: plan.active,
        sort: plan.sort,
        previous_amounts_paise: plan.previousAmountsPaise,
        updated_by: actorId,
      });
      return error ? failureOf("plan-insert", error) : { kind: "ok", value: null };
    }),

  updatePlan: (key, patch, actorId) =>
    run("plan-update", async (admin) => {
      const row: Record<string, unknown> = { updated_by: actorId, updated_at: now() };
      if (patch.name !== undefined) row.name = patch.name;
      if (patch.description !== undefined) row.description = patch.description;
      if (patch.priceUsdCents !== undefined) row.price_usd_cents = patch.priceUsdCents;
      if (patch.durationDays !== undefined) row.duration_days = patch.durationDays;
      if (patch.visible !== undefined) row.visible = patch.visible;
      if (patch.active !== undefined) row.active = patch.active;
      if (patch.sort !== undefined) row.sort = patch.sort;
      if (patch.previousAmountsPaise !== undefined) row.previous_amounts_paise = patch.previousAmountsPaise;
      const { data, error } = await admin.from("plans").update(row).eq("key", key).select("key").maybeSingle();
      if (error) return failureOf("plan-update", error);
      return { kind: "ok", value: Boolean(data) };
    }),

  readFeature: (key) =>
    run("feature-read", async (admin) => {
      const { data, error } = await admin
        .from("features")
        .select("key, name, description, enabled, ai_credit_cost")
        .eq("key", key)
        .maybeSingle();
      if (error) return failureOf("feature-read", error);
      if (!data) return { kind: "ok", value: null };
      const row = data as Record<string, unknown>;
      const value: FeatureRecord = {
        key: String(row.key),
        name: String(row.name),
        description: typeof row.description === "string" ? row.description : "",
        enabled: row.enabled !== false,
        aiCreditCost: typeof row.ai_credit_cost === "number" ? row.ai_credit_cost : 0,
      };
      return { kind: "ok", value };
    }),

  insertFeature: (feature) =>
    run("feature-insert", async (admin) => {
      const { error } = await admin.from("features").insert({ key: feature.key, name: feature.name, description: feature.description });
      return error ? failureOf("feature-insert", error) : { kind: "ok", value: null };
    }),

  updateFeature: (key, patch) =>
    run("feature-update", async (admin) => {
      const row: Record<string, unknown> = {};
      if (patch.enabled !== undefined) row.enabled = patch.enabled;
      if (patch.aiCreditCost !== undefined) row.ai_credit_cost = patch.aiCreditCost;
      const { data, error } = await admin.from("features").update(row).eq("key", key).select("key").maybeSingle();
      if (error) return failureOf("feature-update", error);
      return { kind: "ok", value: Boolean(data) };
    }),

  readLimit: (planKey, featureKey) =>
    run("limit-read", async (admin) => {
      const { data, error } = await admin
        .from("plan_features")
        .select("limit_value")
        .eq("plan_key", planKey)
        .eq("feature_key", featureKey)
        .maybeSingle();
      if (error) return failureOf("limit-read", error);
      const value = (data as { limit_value?: unknown } | null)?.limit_value;
      return { kind: "ok", value: typeof value === "number" ? value : null };
    }),

  upsertLimit: (planKey, featureKey, limit, period, actorId) =>
    run("limit-upsert", async (admin) => {
      const { error } = await admin
        .from("plan_features")
        .upsert(
          { plan_key: planKey, feature_key: featureKey, limit_value: limit, period, updated_by: actorId, updated_at: now() },
          { onConflict: "plan_key,feature_key" },
        );
      return error ? failureOf("limit-upsert", error) : { kind: "ok", value: null };
    }),
};
