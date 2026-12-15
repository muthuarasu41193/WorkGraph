/** CSV export of user metadata: id, email, name, signup date, plan state, status. Founder and admin only. */
import { can } from "./permissions";
import type { UserListItem } from "./read-users";
import { EXPORT_MAX_ROWS, parseUserListQuery, type UserListQuery } from "./schemas";
import { toCsv } from "./csv";
import { fail, setupRequired, type ActionResult, type AdminWriteStore, type Result } from "./store";
import type { Actor } from "./user-actions";

export const EXPORT_HEADER = ["id", "email", "name", "signup_date", "plan_state", "status"] as const;

export type ExportDeps = {
  store: AdminWriteStore;
  list: (query: UserListQuery, max: number) => Promise<Result<{ items: UserListItem[]; truncated: boolean }>>;
};

export function exportRow(item: UserListItem): string[] {
  return [item.id, item.email ?? "", item.fullName ?? "", item.createdAt.slice(0, 10), item.planState, item.suspended ? "suspended" : "active"];
}

export async function handleUserExport(
  deps: ExportDeps,
  actor: Actor,
  rawParams: Record<string, string | string[] | undefined>,
): Promise<{ ok: true; csv: string; truncated: boolean } | Extract<ActionResult, { ok: false }>> {
  if (!can(actor.role, "export")) return fail("forbidden", "Your role cannot export users.");
  const query = parseUserListQuery(rawParams);
  const { page: _page, ...filters } = query;
  void _page;
  const audit = await deps.store.insertAudit({ actorId: actor.id, action: "users.export", targetUserId: null, details: { filters, maxRows: EXPORT_MAX_ROWS } });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was exported.");
  const listed = await deps.list(query, EXPORT_MAX_ROWS);
  if (listed.kind === "missing") return setupRequired();
  if (listed.kind === "error") return fail("failed", "Could not read the users.");
  return { ok: true, csv: toCsv(EXPORT_HEADER, listed.value.items.map(exportRow)), truncated: listed.value.truncated };
}
