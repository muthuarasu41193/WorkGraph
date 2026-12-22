/** Database side of campus ambassadors. Server-only, service role. */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { CLAIM_WINDOW_DAYS, newAmbassadorCode, type AmbassadorRow, type AmbassadorStatus } from "./ambassador";

export type ApplyResult = "created" | "already";
export type ClaimResult = "claimed" | "ignored";

export type AmbassadorStore = {
  mine(userId: string): Promise<AmbassadorRow | null>;
  apply(userId: string, college: string): Promise<ApplyResult>;
  /** Counts a sign-up for an approved ambassador, once per new account, never for themselves. */
  claim(userId: string, code: string, now: Date): Promise<ClaimResult>;
  list(): Promise<AmbassadorRow[]>;
  decide(userId: string, decision: Exclude<AmbassadorStatus, "pending">, staffId: string): Promise<boolean>;
};

function requireAdmin() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("ambassadors_unavailable");
  return admin;
}

const COLUMNS = "user_id, code, college, status";

function toRow(row: Record<string, unknown>, referrals = 0): AmbassadorRow {
  return {
    userId: String(row.user_id),
    code: String(row.code),
    college: String(row.college),
    status: row.status as AmbassadorStatus,
    referrals,
  };
}

async function referralCount(code: string): Promise<number> {
  const { count, error } = await requireAdmin()
    .from("ambassador_referrals")
    .select("referred_user_id", { count: "exact", head: true })
    .eq("code", code);
  if (error) throw error;
  return count ?? 0;
}

export const supabaseAmbassadorStore: AmbassadorStore = {
  async mine(userId) {
    const { data, error } = await requireAdmin().from("ambassadors").select(COLUMNS).eq("user_id", userId).maybeSingle();
    if (error) {
      if (!isMissingRelationError(error)) logRouteError("ambassador/mine", error);
      return null;
    }
    return data ? toRow(data, data.status === "approved" ? await referralCount(String(data.code)) : 0) : null;
  },

  async apply(userId, college) {
    const admin = requireAdmin();
    // A code clash is one in a billion; try a few times, then give up loudly.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { data, error } = await admin
        .from("ambassadors")
        .upsert({ user_id: userId, code: newAmbassadorCode(), college }, { onConflict: "user_id", ignoreDuplicates: true })
        .select("user_id");
      if (!error) return (data ?? []).length > 0 ? "created" : "already";
      if ((error as { code?: string }).code !== "23505") throw error;
    }
    throw new Error("ambassador_code_clash");
  },

  async claim(userId, code, now) {
    const admin = requireAdmin();
    const { data: ambassador, error } = await admin
      .from("ambassadors")
      .select("user_id")
      .eq("code", code)
      .eq("status", "approved")
      .maybeSingle();
    if (error) throw error;
    if (!ambassador || String(ambassador.user_id) === userId) return "ignored";

    const { data: account, error: accountError } = await admin.auth.admin.getUserById(userId);
    if (accountError) throw accountError;
    const created = account.user?.created_at ? new Date(account.user.created_at).getTime() : 0;
    if (!created || now.getTime() - created > CLAIM_WINDOW_DAYS * 86_400_000) return "ignored";

    const { data, error: insertError } = await admin
      .from("ambassador_referrals")
      .upsert({ referred_user_id: userId, code }, { onConflict: "referred_user_id", ignoreDuplicates: true })
      .select("referred_user_id");
    if (insertError) throw insertError;
    return (data ?? []).length > 0 ? "claimed" : "ignored";
  },

  async list() {
    const admin = requireAdmin();
    const { data, error } = await admin
      .from("ambassadors")
      .select(COLUMNS)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      if (!isMissingRelationError(error)) logRouteError("ambassador/list", error);
      return [];
    }
    return Promise.all((data ?? []).map(async (row) => toRow(row, row.status === "approved" ? await referralCount(String(row.code)) : 0)));
  },

  async decide(userId, decision, staffId) {
    const { data, error } = await requireAdmin()
      .from("ambassadors")
      .update({ status: decision, decided_at: new Date().toISOString(), decided_by: staffId })
      .eq("user_id", userId)
      .select("user_id");
    if (error) throw error;
    return (data ?? []).length > 0;
  },
};

/** The page and the sign-up claim run only once the tables exist. */
export async function ambassadorsAvailable(): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("ambassadors").select("user_id").limit(1);
  if (error) {
    if (!isMissingRelationError(error)) logRouteError("ambassador/available", error);
    return false;
  }
  return true;
}
