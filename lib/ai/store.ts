/** Server-only database access for AI cost tracking. Missing tables mean legacy mode: nothing is recorded. */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { GROQ_PROVIDER, type ModelPricing } from "./pricing";

export type AiUsageRow = {
  userId: string | null;
  feature: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  costIsEstimate: boolean;
  status: "ok" | "error";
  errorCode: string | null;
};

export type AiSettings = { monthlyBudgetUsd: number; perUserDailyCeiling: number; alertThresholdPct: number };

export const DEFAULT_AI_SETTINGS: AiSettings = {
  monthlyBudgetUsd: 25,
  perUserDailyCeiling: 150,
  alertThresholdPct: 80,
};

export interface AiStore {
  insertUsage(row: AiUsageRow): Promise<void>;
  readPricing(model: string): Promise<ModelPricing | null>;
  /** null when the table is missing (legacy mode). */
  readSettings(): Promise<AiSettings | null>;
  /** null when the function is missing (legacy mode). */
  readMonthSpend(since: Date): Promise<number | null>;
}

function positive(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}

export const supabaseAiStore: AiStore = {
  async insertUsage(row) {
    const admin = createSupabaseAdminClient();
    if (!admin) return;
    const { error } = await admin.from("ai_usage").insert({
      user_id: row.userId,
      feature: row.feature,
      provider: GROQ_PROVIDER,
      model: row.model,
      input_tokens: row.inputTokens,
      output_tokens: row.outputTokens,
      estimated_cost_usd: row.estimatedCostUsd,
      cost_is_estimate: row.costIsEstimate,
      status: row.status,
      error_code: row.errorCode,
    });
    if (error && !isMissingRelationError(error)) throw error;
  },

  async readPricing(model) {
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    const { data, error } = await admin
      .from("ai_pricing")
      .select("input_usd_per_mtok, output_usd_per_mtok")
      .eq("provider", GROQ_PROVIDER)
      .eq("model", model)
      .maybeSingle();
    if (error) {
      if (!isMissingRelationError(error)) logRouteError("ai/pricing", error);
      return null;
    }
    const row = data as { input_usd_per_mtok?: unknown; output_usd_per_mtok?: unknown } | null;
    const input = positive(row?.input_usd_per_mtok);
    const output = positive(row?.output_usd_per_mtok);
    return input === null || output === null ? null : { inputUsdPerMtok: input, outputUsdPerMtok: output };
  },

  async readSettings() {
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    const { data, error } = await admin
      .from("ai_settings")
      .select("monthly_budget_usd, per_user_daily_ceiling, alert_threshold_pct")
      .maybeSingle();
    if (error) {
      if (!isMissingRelationError(error)) logRouteError("ai/settings", error);
      return null;
    }
    const row = data as Record<string, unknown> | null;
    if (!row) return null;
    return {
      monthlyBudgetUsd: positive(row.monthly_budget_usd) ?? DEFAULT_AI_SETTINGS.monthlyBudgetUsd,
      perUserDailyCeiling: positive(row.per_user_daily_ceiling) || DEFAULT_AI_SETTINGS.perUserDailyCeiling,
      alertThresholdPct: positive(row.alert_threshold_pct) || DEFAULT_AI_SETTINGS.alertThresholdPct,
    };
  },

  async readMonthSpend(since) {
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    const { data, error } = await admin.rpc("ai_spend_since", { p_since: since.toISOString() });
    if (error) {
      if (!isMissingRelationError(error)) logRouteError("ai/spend", error);
      return null;
    }
    return positive(data);
  },
};

/** This person's AI calls since `since`; null if they could not be counted. No table means nothing is recorded. */
export async function countAiCalls(userId: string, since: Date): Promise<number | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { count, error } = await admin
    .from("ai_usage")
    .select("user_id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since.toISOString());
  if (error) return isMissingRelationError(error) ? 0 : null;
  return count ?? 0;
}
