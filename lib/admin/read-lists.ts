/** Server-only reads for the audit log and staff pages. */
import type { StaffRole } from "@/lib/access/types";
import { uuidSchema } from "@/lib/validation/primitives";

import { dateBounds } from "./period";
import { sanitizeSearchTerm } from "./schemas";
import { failureOf, run } from "./store-supabase";
import type { Result } from "./store";

export const AUDIT_PAGE_SIZE = 50;

export type AuditRow = { id: string; actorId: string; actorLabel: string; action: string; targetUserId: string | null; details: Record<string, unknown>; createdAt: string };
export type StaffRow = { userId: string; role: StaffRole; label: string; createdAt: string };

type Row = Record<string, unknown>;

/** Names for a set of ids, from profiles. Missing profiles fall back to the id. */
async function labelsFor(admin: Parameters<Parameters<typeof run>[1]>[0], ids: string[]): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  if (ids.length === 0) return labels;
  const { data } = await admin.from("profiles").select("id, email, full_name").in("id", ids);
  for (const row of (data ?? []) as Row[]) labels.set(String(row.id), String(row.email ?? row.full_name ?? row.id));
  return labels;
}

export function listAudit(params: { q?: string; page: number; from?: string; to?: string }): Promise<Result<{ rows: AuditRow[]; total: number }>> {
  return run("audit-list", async (admin) => {
    let query = admin
      .from("admin_audit_log")
      .select("id, actor_id, action, target_user_id, details, created_at", { count: "exact" })
      .order("created_at", { ascending: false });
    const { gte, lt } = dateBounds(params);
    if (gte) query = query.gte("created_at", gte);
    if (lt) query = query.lt("created_at", lt);
    const term = params.q?.trim();
    if (term) {
      if (uuidSchema.safeParse(term).success) query = query.or(`actor_id.eq.${term},target_user_id.eq.${term}`);
      else {
        const safe = sanitizeSearchTerm(term);
        query = safe ? query.ilike("action", `${safe}%`) : query.eq("id", "00000000-0000-0000-0000-000000000000");
      }
    }
    const from = (params.page - 1) * AUDIT_PAGE_SIZE;
    const { data, count, error } = await query.range(from, from + AUDIT_PAGE_SIZE - 1);
    if (error) return failureOf("audit-list", error);
    const list = (data ?? []) as Row[];
    const labels = await labelsFor(admin, [...new Set(list.map((r) => String(r.actor_id)))]);
    const rows = list.map((r) => ({
      id: String(r.id),
      actorId: String(r.actor_id),
      actorLabel: labels.get(String(r.actor_id)) ?? String(r.actor_id),
      action: String(r.action),
      targetUserId: typeof r.target_user_id === "string" ? r.target_user_id : null,
      details: (r.details && typeof r.details === "object" ? r.details : {}) as Record<string, unknown>,
      createdAt: String(r.created_at),
    }));
    return { kind: "ok", value: { rows, total: count ?? rows.length } };
  });
}

export function listStaff(): Promise<Result<StaffRow[]>> {
  return run("staff-list", async (admin) => {
    const { data, error } = await admin.from("staff_roles").select("user_id, role, created_at").order("created_at", { ascending: true }).limit(200);
    if (error) return failureOf("staff-list", error);
    const list = (data ?? []) as Row[];
    const labels = await labelsFor(admin, list.map((r) => String(r.user_id)));
    return {
      kind: "ok",
      value: list.map((r) => ({ userId: String(r.user_id), role: r.role as StaffRole, label: labels.get(String(r.user_id)) ?? String(r.user_id), createdAt: String(r.created_at) })),
    };
  });
}
