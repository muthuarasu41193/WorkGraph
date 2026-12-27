/**
 * Server-only usage ledger. Callers must pass the authenticated session user id.
 * Never accept a user id from the client body.
 */
import { isMissingColumnError, isMissingRelationError } from "@/lib/db/missing-relation";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { uuidSchema } from "@/lib/validation/primitives";

import { isPaidFeature, type PaidFeature } from "./features";
import { predictedSince } from "./predicted-ledger";

export type UsageCountQuery = (userId: string, feature: PaidFeature, sinceIso: string) => Promise<number>;
export type UsageInsert = (userId: string, feature: PaidFeature) => Promise<void>;

export class UsageError extends Error {
  readonly code: "usage_count_failed" | "usage_record_failed" | "usage_invalid";

  constructor(code: UsageError["code"]) {
    super(code);
    this.name = code;
    this.code = code;
  }
}

function assertUsageArgs(userId: string, feature: string): asserts feature is PaidFeature {
  if (!uuidSchema.safeParse(userId).success || !isPaidFeature(feature)) {
    throw new UsageError("usage_invalid");
  }
}

/** Free-month question unlocks alone, without predicted questions. */
export async function unlocksSince(userId: string, since: Date): Promise<number> {
  return ledgerCount(userId, "question_unlock", since.toISOString());
}

async function defaultCount(userId: string, feature: PaidFeature, sinceIso: string): Promise<number> {
  const count = await ledgerCount(userId, feature, sinceIso);
  // Predicted questions share the free month with unlocks.
  return feature === "question_unlock" ? count + (await predictedSince(userId, new Date(sinceIso))) : count;
}

async function ledgerCount(userId: string, feature: PaidFeature, sinceIso: string): Promise<number> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new UsageError("usage_count_failed");

  if (feature === "countdown" || feature === "practice_feedback") {
    // Phase 4 ledgers. Before their migration runs, nothing has been used.
    const own = admin
      .from(feature === "countdown" ? "countdowns" : "practice_attempts")
      .select("user_id", { count: "exact" })
      .eq("user_id", userId)
      .gte("created_at", sinceIso);
    // A Company Sprint's practice has its own cap and does not use up the free one.
    const result = await (feature === "practice_feedback" ? own.neq("source", "sprint") : own).limit(1);
    if (result.error && isMissingRelationError(result.error)) return 0;
    if (result.error || typeof result.count !== "number") throw new UsageError("usage_count_failed");
    if (feature !== "practice_feedback") return result.count;
    // Vault AI uses come off the same monthly number.
    const vault = await admin
      .from("vault_ai_uses")
      .select("user_id", { count: "exact" })
      .eq("user_id", userId)
      .gte("created_at", sinceIso)
      .limit(1);
    if (vault.error && isMissingRelationError(vault.error)) return result.count;
    if (vault.error || typeof vault.count !== "number") throw new UsageError("usage_count_failed");
    return result.count + vault.count;
  }

  // Question unlocks are their own ledger. Before its migration runs, nothing has been used.
  const query =
    feature === "question_unlock"
      ? // Not a HEAD request: a missing table then comes back with no error to recognise.
        admin.from("question_unlocks").select("question_id", { count: "exact" }).limit(1)
      : admin.from("feature_usage").select("id", { count: "exact", head: true }).eq("feature", feature);
  const scoped = query.eq("user_id", userId).gte("created_at", sinceIso);
  // Unlocks earned by contributing do not use up the free month.
  let { count, error } = await (feature === "question_unlock" ? scoped.eq("source", "free") : scoped);
  // Before the contribute migration there is no source column: every unlock was a free one.
  if (error && feature === "question_unlock" && isMissingColumnError(error)) {
    ({ count, error } = await admin
      .from("question_unlocks")
      .select("question_id", { count: "exact" })
      .eq("user_id", userId)
      .gte("created_at", sinceIso)
      .limit(1));
  }

  const noUnlocks = error && feature === "question_unlock" && isMissingRelationError(error);
  if (noUnlocks) count = 0;
  else if (error) throw new UsageError("usage_count_failed");
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) {
    throw new UsageError("usage_count_failed");
  }
  return count;
}

async function defaultInsert(userId: string, feature: PaidFeature): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new UsageError("usage_record_failed");

  const { error } = await admin.from("feature_usage").insert({
    user_id: userId,
    feature,
  });
  if (error) throw new UsageError("usage_record_failed");
}

/** How many times this session user used `feature` since `since` (inclusive). */
export async function countUsageSince(
  userId: string,
  feature: PaidFeature,
  since: Date,
  deps?: { query?: UsageCountQuery },
): Promise<number> {
  assertUsageArgs(userId, feature);
  const sinceIso = since.toISOString();
  const query = deps?.query ?? defaultCount;
  try {
    return await query(userId, feature, sinceIso);
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError("usage_count_failed");
  }
}

/** Record one use for the session user. Service role writes the row. */
export async function recordUsage(
  userId: string,
  feature: PaidFeature,
  deps?: { insert?: UsageInsert },
): Promise<void> {
  assertUsageArgs(userId, feature);
  const insert = deps?.insert ?? defaultInsert;
  try {
    await insert(userId, feature);
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError("usage_record_failed");
  }
}
