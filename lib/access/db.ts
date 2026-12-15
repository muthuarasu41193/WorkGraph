/**
 * Server-only reads for the access decision, through the service-role client.
 * Each read says whether the answer was found, the table does not exist yet
 * ("missing", legacy mode) or the read really failed ("error").
 */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import type { AccessGrant, StaffRole } from "./types";

export type Read<T> = { kind: "ok"; value: T } | { kind: "missing" } | { kind: "error" };

export type AuthIdentity = { email: string | null; emailConfirmed: boolean };

export interface AccessDb {
  readStaffRole(userId: string): Promise<Read<StaffRole | null>>;
  countFounders(): Promise<Read<number>>;
  readAuthIdentity(userId: string): Promise<Read<AuthIdentity | null>>;
  readSuspended(userId: string): Promise<Read<boolean>>;
  readFeatureEnabled(feature: string): Promise<Read<boolean | null>>;
  readGrants(userId: string): Promise<Read<AccessGrant[]>>;
}

const ROLES = new Set<string>(["founder", "admin", "support"]);

function toDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseGrantRow(row: Record<string, unknown>): AccessGrant | null {
  const { kind, scope_type: scopeType, scope_key: scopeKey } = row;
  if (kind !== "allow" && kind !== "deny") return null;
  if (scopeType !== "feature" && scopeType !== "plan") return null;
  if (typeof scopeKey !== "string" || !scopeKey) return null;
  return { kind, scopeType, scopeKey, expiresAt: toDate(row.expires_at), revokedAt: toDate(row.revoked_at) };
}

function failure(scope: string, error: unknown): { kind: "missing" } | { kind: "error" } {
  if (isMissingRelationError(error)) return { kind: "missing" };
  logRouteError(`access/${scope}`, error);
  return { kind: "error" };
}

/** No service-role client: behave as if the new tables are not there (legacy mode). */
const NO_CLIENT = { kind: "missing" } as const;

export const supabaseAccessDb: AccessDb = {
  async readStaffRole(userId) {
    const admin = createSupabaseAdminClient();
    if (!admin) return NO_CLIENT;
    try {
      const { data, error } = await admin.from("staff_roles").select("role").eq("user_id", userId).maybeSingle();
      if (error) return failure("staff-role", error);
      const role = (data as { role?: unknown } | null)?.role;
      return { kind: "ok", value: typeof role === "string" && ROLES.has(role) ? (role as StaffRole) : null };
    } catch (error) {
      return failure("staff-role", error);
    }
  },

  async countFounders() {
    const admin = createSupabaseAdminClient();
    if (!admin) return NO_CLIENT;
    try {
      const { count, error } = await admin
        .from("staff_roles")
        .select("user_id", { count: "exact", head: true })
        .eq("role", "founder");
      if (error) return failure("founder-count", error);
      return typeof count === "number" ? { kind: "ok", value: count } : { kind: "error" };
    } catch (error) {
      return failure("founder-count", error);
    }
  },

  async readAuthIdentity(userId) {
    const admin = createSupabaseAdminClient();
    if (!admin) return { kind: "error" };
    try {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) return failure("auth-identity", error);
      const user = data?.user;
      if (!user) return { kind: "ok", value: null };
      return { kind: "ok", value: { email: user.email ?? null, emailConfirmed: Boolean(user.email_confirmed_at) } };
    } catch (error) {
      return failure("auth-identity", error);
    }
  },

  async readSuspended(userId) {
    const admin = createSupabaseAdminClient();
    if (!admin) return NO_CLIENT;
    try {
      const { data, error } = await admin.from("account_status").select("status").eq("user_id", userId).maybeSingle();
      if (error) return failure("account-status", error);
      return { kind: "ok", value: (data as { status?: unknown } | null)?.status === "suspended" };
    } catch (error) {
      return failure("account-status", error);
    }
  },

  async readFeatureEnabled(feature) {
    const admin = createSupabaseAdminClient();
    if (!admin) return NO_CLIENT;
    try {
      const { data, error } = await admin.from("features").select("enabled").eq("key", feature).maybeSingle();
      if (error) return failure("features", error);
      const enabled = (data as { enabled?: unknown } | null)?.enabled;
      return { kind: "ok", value: typeof enabled === "boolean" ? enabled : null };
    } catch (error) {
      return failure("features", error);
    }
  },

  async readGrants(userId) {
    const admin = createSupabaseAdminClient();
    if (!admin) return NO_CLIENT;
    try {
      const { data, error } = await admin
        .from("access_grants")
        .select("kind, scope_type, scope_key, expires_at, revoked_at")
        .eq("user_id", userId)
        .is("revoked_at", null)
        .limit(200);
      if (error) return failure("grants", error);
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      return { kind: "ok", value: rows.flatMap((row) => parseGrantRow(row) ?? []) };
    } catch (error) {
      return failure("grants", error);
    }
  },
};
