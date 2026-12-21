/** The database functions of the contribute migration, called with the service role. Server-only. */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export type RpcResult = { status: string } & Record<string, unknown>;
/** Status "missing" means the migration has not been run. */
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;

export const supabaseRpc: Rpc = async (fn, args) => {
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: "missing" };
  const { data, error } = await admin.rpc(fn, args);
  if (error) {
    if (isMissingRelationError(error)) return { status: "missing" };
    logRouteError(`questions/${fn}`, error);
    return { status: "error" };
  }
  return data as RpcResult;
};
