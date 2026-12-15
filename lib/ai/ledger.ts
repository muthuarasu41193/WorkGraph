/** Server-only feature_usage reads and writes for the AI gate. */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export type ReserveResult =
  | { kind: "reserved"; id: string }
  | { kind: "limit" }
  /** The atomic function is not installed yet: use the count-then-record path. */
  | { kind: "legacy" }
  | { kind: "error" };

export interface UsageLedger {
  reserve(userId: string, feature: string, limit: number, since: Date): Promise<ReserveResult>;
  /** Record one use. A table that rejects the key (migration not run) is ignored. */
  record(userId: string, feature: string): Promise<"ok" | "legacy" | "error">;
  release(userId: string, id: string): Promise<void>;
  /** Uses of any feature since `since`, or null if it could not be counted. */
  countAll(userId: string, since: Date): Promise<number | null>;
}

/** Postgres check_violation: the feature key is not in the old constraint list yet. */
const CHECK_VIOLATION = "23514";

export const supabaseLedger: UsageLedger = {
  async reserve(userId, feature, limit, since) {
    const admin = createSupabaseAdminClient();
    if (!admin) return { kind: "error" };
    try {
      const { data, error } = await admin.rpc("reserve_feature_use", {
        p_user: userId,
        p_feature: feature,
        p_limit: limit,
        p_since: since.toISOString(),
      });
      if (error) return isMissingRelationError(error) ? { kind: "legacy" } : { kind: "error" };
      return typeof data === "string" && data ? { kind: "reserved", id: data } : { kind: "limit" };
    } catch {
      return { kind: "error" };
    }
  },

  async record(userId, feature) {
    const admin = createSupabaseAdminClient();
    if (!admin) return "error";
    const { error } = await admin.from("feature_usage").insert({ user_id: userId, feature });
    if (!error) return "ok";
    return (error as { code?: string }).code === CHECK_VIOLATION ? "legacy" : "error";
  },

  async release(userId, id) {
    const admin = createSupabaseAdminClient();
    if (!admin) return;
    await admin.from("feature_usage").delete().eq("id", id).eq("user_id", userId);
  },

  async countAll(userId, since) {
    const admin = createSupabaseAdminClient();
    if (!admin) return null;
    try {
      const { count, error } = await admin
        .from("feature_usage")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", since.toISOString());
      return error || typeof count !== "number" ? null : count;
    } catch {
      return null;
    }
  },
};
