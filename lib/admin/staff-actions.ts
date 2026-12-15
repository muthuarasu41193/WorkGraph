/**
 * Staff management. Founder only. Nobody can change their own role, a founder row is never
 * changed from the panel (founders are added by SQL, and the database also locks the last one),
 * and only admin and support can be granted here.
 */
import { logRouteError } from "@/lib/security/log";
import { uuidSchema } from "@/lib/validation/primitives";

import { can } from "./permissions";
import { staffActionSchema } from "./schemas";
import { fail, setupRequired, type ActionResult, type Result } from "./store";
import type { ActionDeps, Actor } from "./user-actions";

async function resolveTarget(deps: ActionDeps, identifier: string): Promise<{ id: string } | ActionResult> {
  const direct = uuidSchema.safeParse(identifier);
  const found = await deps.store.findUserId(direct.success ? direct.data : identifier);
  if (found.kind === "error") return fail("failed", "Could not look up that user.");
  if (found.kind === "missing" || !found.value) return fail("not_found", "No user matches that email or id.");
  return { id: found.value };
}

export async function handleStaffAction(deps: ActionDeps, actor: Actor, rawBody: unknown): Promise<ActionResult> {
  const { store } = deps;
  if (!can(actor.role, "manage_staff")) return fail("forbidden", "Only the founder can manage staff.");
  const parsed = staffActionSchema.safeParse(rawBody);
  if (!parsed.success) return fail("invalid", "That request is not valid.");
  const action = parsed.data;

  let targetId: string;
  if (action.action === "add") {
    const target = await resolveTarget(deps, action.identifier);
    if (!("id" in target)) return target;
    targetId = target.id;
  } else {
    targetId = action.userId;
  }
  if (targetId === actor.id) return fail("forbidden", "You cannot change your own role.");

  const current = await store.readRole(targetId);
  if (current.kind === "missing") return setupRequired();
  if (current.kind === "error") return fail("failed", "Could not read the current role.");
  if (current.value === "founder") return fail("forbidden", "A founder role cannot be changed from the panel.");
  if (action.action === "add" && current.value) return fail("conflict", "That user is already staff. Change their role instead.");
  if (action.action !== "add" && !current.value) return fail("not_found", "That user is not staff.");

  const details =
    action.action === "remove" ? { previousRole: current.value } : { role: action.role, previousRole: current.value };
  const audit = await store.insertAudit({ actorId: actor.id, action: `staff.${action.action}`, targetUserId: targetId, details });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was changed.");

  let outcome: Result<null>;
  try {
    outcome =
      action.action === "add" ? await store.insertRole(targetId, action.role, actor.id)
      : action.action === "set_role" ? await store.updateRole(targetId, action.role)
      : await store.deleteRole(targetId);
  } catch (error) {
    logRouteError("admin/staff-action", error);
    outcome = { kind: "error" };
  }
  if (outcome.kind === "ok") return { ok: true, data: { userId: targetId } };
  try {
    await store.insertAudit({ actorId: actor.id, action: `staff.${action.action}.failed`, targetUserId: targetId, details: {} });
  } catch (error) {
    logRouteError("admin/audit-failed", error);
  }
  return outcome.kind === "missing" ? setupRequired() : fail("failed", "The change could not be saved.");
}
