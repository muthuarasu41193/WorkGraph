/** Service-role implementation of the admin write store. Server-only. */
import { supabaseAccessDb } from "@/lib/access/db";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { uuidSchema } from "@/lib/validation/primitives";

import type { AdminWriteStore, GrantRecord, Result } from "./store";

const NO_CLIENT = { kind: "error" } as const;

export function failureOf(scope: string, error: unknown): { kind: "missing" } | { kind: "error" } {
  if (isMissingRelationError(error)) return { kind: "missing" };
  logRouteError(`admin/${scope}`, error);
  return { kind: "error" };
}

function toDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Escape LIKE wildcards so an email is matched exactly (case-insensitive). */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function run<T>(scope: string, work: (admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>) => Promise<Result<T>>): Promise<Result<T>> {
  const admin = createSupabaseAdminClient();
  if (!admin) return NO_CLIENT;
  try {
    return await work(admin);
  } catch (error) {
    return failureOf(scope, error);
  }
}

export const supabaseAdminStore: AdminWriteStore = {
  userExists: (userId) =>
    run("user-exists", async (admin) => {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) {
        if ((error as { status?: number }).status === 404) return { kind: "ok", value: false };
        return failureOf("user-exists", error);
      }
      return { kind: "ok", value: Boolean(data?.user) };
    }),

  readRole: (userId) => supabaseAccessDb.readStaffRole(userId),

  findUserId: (identifier) =>
    run("find-user", async (admin) => {
      const isId = uuidSchema.safeParse(identifier).success;
      const query = admin.from("profiles").select("id").limit(2);
      const { data, error } = await (isId ? query.eq("id", identifier) : query.ilike("email", escapeLike(identifier)));
      if (error) return failureOf("find-user", error);
      const rows = (data ?? []) as { id: string }[];
      return { kind: "ok", value: rows.length === 1 ? rows[0].id : null };
    }),

  insertAudit: (entry) =>
    run("audit", async (admin) => {
      const { error } = await admin.from("admin_audit_log").insert({
        actor_id: entry.actorId,
        action: entry.action,
        target_user_id: entry.targetUserId,
        details: entry.details,
      });
      return error ? failureOf("audit", error) : { kind: "ok", value: null };
    }),

  insertGrant: (grant) =>
    run("grant-insert", async (admin) => {
      const { data, error } = await admin
        .from("access_grants")
        .insert({
          user_id: grant.userId,
          kind: grant.kind,
          scope_type: grant.scopeType,
          scope_key: grant.scopeKey,
          expires_at: grant.expiresAt?.toISOString() ?? null,
          reason: grant.reason,
          granted_by: grant.grantedBy,
        })
        .select("id")
        .single();
      if (error || !data) return failureOf("grant-insert", error);
      return { kind: "ok", value: { id: String((data as { id: unknown }).id) } };
    }),

  readGrant: (userId, grantId) =>
    run("grant-read", async (admin) => {
      const { data, error } = await admin
        .from("access_grants")
        .select("id, user_id, kind, scope_type, scope_key, expires_at, revoked_at")
        .eq("id", grantId)
        .eq("user_id", userId)
        .maybeSingle();
      if (error) return failureOf("grant-read", error);
      if (!data) return { kind: "ok", value: null };
      const row = data as Record<string, unknown>;
      const record: GrantRecord = {
        id: String(row.id),
        userId: String(row.user_id),
        kind: row.kind === "deny" ? "deny" : "allow",
        scopeType: row.scope_type === "plan" ? "plan" : "feature",
        scopeKey: String(row.scope_key),
        expiresAt: toDate(row.expires_at),
        revokedAt: toDate(row.revoked_at),
      };
      return { kind: "ok", value: record };
    }),

  revokeGrant: (userId, grantId, now) =>
    run("grant-revoke", async (admin) => {
      const { data, error } = await admin
        .from("access_grants")
        .update({ revoked_at: now.toISOString() })
        .eq("id", grantId)
        .eq("user_id", userId)
        .is("revoked_at", null)
        .select("id");
      if (error) return failureOf("grant-revoke", error);
      return { kind: "ok", value: Array.isArray(data) && data.length === 1 };
    }),

  setGrantExpiry: (userId, grantId, expiresAt) =>
    run("grant-extend", async (admin) => {
      const { data, error } = await admin
        .from("access_grants")
        .update({ expires_at: expiresAt.toISOString() })
        .eq("id", grantId)
        .eq("user_id", userId)
        .is("revoked_at", null)
        .select("id");
      if (error) return failureOf("grant-extend", error);
      return { kind: "ok", value: Array.isArray(data) && data.length === 1 };
    }),

  setSuspended: (userId, suspended, reason, actorId) =>
    run("status", async (admin) => {
      const { error } = await admin.from("account_status").upsert(
        {
          user_id: userId,
          status: suspended ? "suspended" : "active",
          reason,
          updated_by: actorId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
      return error ? failureOf("status", error) : { kind: "ok", value: null };
    }),

  insertNote: (userId, authorId, body) =>
    run("note", async (admin) => {
      const { data, error } = await admin
        .from("admin_notes")
        .insert({ user_id: userId, author_id: authorId, body })
        .select("id")
        .single();
      if (error || !data) return failureOf("note", error);
      return { kind: "ok", value: { id: String((data as { id: unknown }).id) } };
    }),

  insertRole: (userId, role, grantedBy) =>
    run("role-insert", async (admin) => {
      const { error } = await admin.from("staff_roles").insert({ user_id: userId, role, granted_by: grantedBy });
      return error ? failureOf("role-insert", error) : { kind: "ok", value: null };
    }),

  updateRole: (userId, role) =>
    run("role-update", async (admin) => {
      const { error } = await admin.from("staff_roles").update({ role }).eq("user_id", userId).neq("role", "founder");
      return error ? failureOf("role-update", error) : { kind: "ok", value: null };
    }),

  deleteRole: (userId) =>
    run("role-delete", async (admin) => {
      const { error } = await admin.from("staff_roles").delete().eq("user_id", userId).neq("role", "founder");
      return error ? failureOf("role-delete", error) : { kind: "ok", value: null };
    }),
};
