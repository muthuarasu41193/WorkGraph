/**
 * Caps on predicted interview questions, kept as zero-cost rows in ai_usage so no new table is
 * needed. Server-only. Only names, counts and dates: never a job description or a question.
 */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/** One row per AI call asked for: the cost cap, for everyone. */
export const PREDICT_RUN = "question_predict_run";
/** One row per predicted question given to a free account: counts toward its 5 a month. */
export const PREDICTED_QUESTION = "question_predicted";

type Limit = number | (() => Promise<number>);

export type PredictedLedger = {
  count(userId: string, feature: string, since: Date): Promise<number>;
  /**
   * Ids of the new rows, or null when they would pass the limit. A limit that depends on other
   * records is given as a function: it is read after the rows are in.
   */
  reserve(userId: string, feature: string, n: number, limit: Limit, since: Date): Promise<string[] | null>;
  release(userId: string, ids: readonly string[]): Promise<void>;
};

function requireAdmin() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("predicted_ledger_unavailable");
  return admin;
}

async function count(userId: string, feature: string, since: Date): Promise<number> {
  // Not a HEAD request: a missing table then comes back with an error to recognise.
  const { count: rows, error } = await requireAdmin()
    .from("ai_usage")
    .select("id", { count: "exact" })
    .eq("user_id", userId)
    .eq("feature", feature)
    .gte("created_at", since.toISOString())
    .limit(1);
  if (error) throw error;
  if (typeof rows !== "number") throw new Error("predicted_count_failed");
  return rows;
}

async function release(userId: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await requireAdmin().from("ai_usage").delete().in("id", [...ids]).eq("user_id", userId);
  if (error) throw error;
}

export const supabasePredictedLedger: PredictedLedger = {
  count,
  release,
  /**
   * Insert first, count after: of any requests that all pass, the last one to insert counted all
   * of them, so parallel requests cannot pass the limit together.
   */
  async reserve(userId, feature, n, limit, since) {
    if (n < 1) return null;
    const { data, error } = await requireAdmin()
      .from("ai_usage")
      .insert(
        Array.from({ length: n }, () => ({
          user_id: userId,
          feature,
          model: "quota",
          status: "ok",
          cost_is_estimate: false,
        })),
      )
      .select("id");
    if (error) throw error;
    const ids = (data ?? []).map((row) => String(row.id));
    try {
      const max = typeof limit === "number" ? limit : await limit();
      if ((await count(userId, feature, since)) <= max) return ids;
    } catch (failure) {
      await release(userId, ids);
      throw failure;
    }
    await release(userId, ids);
    return null;
  },
};

/** Predicted questions a free account was given since `since`. None before the AI tables exist. */
export async function predictedSince(userId: string, since: Date): Promise<number> {
  try {
    return await count(userId, PREDICTED_QUESTION, since);
  } catch (error) {
    if (isMissingRelationError(error)) return 0;
    throw error;
  }
}
