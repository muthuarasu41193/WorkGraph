/**
 * Admin writes on one user. Order: permission, validation, target checks, audit entry, then the change.
 * The audit entry is written first: no audit trail means no change. If the change then fails, a
 * `.failed` entry is added. Missing tables refuse with a clear message instead of pretending.
 */
import { logRouteError } from "@/lib/security/log";
import { uuidSchema } from "@/lib/validation/primitives";
import type { StaffRole } from "@/lib/access/types";

import { can, canActOnTarget } from "./permissions";
import { userActionSchema, type UserAction } from "./schemas";
import { fail, setupRequired, type ActionResult, type AdminWriteStore, type Result } from "./store";

export type Actor = { id: string; role: StaffRole };
export type ActionDeps = { store: AdminWriteStore; now?: () => Date };

const DAY_MS = 24 * 60 * 60 * 1000;
const addDays = (from: Date, days: number) => new Date(from.getTime() + days * DAY_MS);

type Prepared = {
  details: Record<string, unknown>;
  run: () => Promise<Result<Record<string, unknown>>>;
};
type Prep = { ok: true; value: Prepared } | { ok: false; result: Extract<ActionResult, { ok: false }> };

const NEEDS_TARGET_CHECK = new Set(["suspend", "reactivate", "block_feature"]);
const ok = (value: Prepared): Prep => ({ ok: true, value });
const refuse = (result: Extract<ActionResult, { ok: false }>): Prep => ({ ok: false, result });
const done = <T extends Record<string, unknown>>(value: T): Result<Record<string, unknown>> => ({ kind: "ok", value });

function expiryFor(now: Date, days: number | null | undefined): Date | null {
  return typeof days === "number" ? addDays(now, days) : null;
}

async function prepareExtend(store: AdminWriteStore, targetId: string, action: Extract<UserAction, { action: "extend_grant" }>, now: Date): Promise<Prep> {
  const grant = await store.readGrant(targetId, action.grantId);
  if (grant.kind === "missing") return refuse(setupRequired());
  if (grant.kind === "error") return refuse(fail("failed", "Could not read the grant."));
  const row = grant.value;
  // The grant must belong to this user: a grant id from another account is "not found".
  if (!row) return refuse(fail("not_found", "Grant not found for this user."));
  if (row.kind !== "allow" || row.revokedAt) return refuse(fail("conflict", "Only an active allow grant can be extended."));
  if (!row.expiresAt) return refuse(fail("conflict", "This grant has no end date, so there is nothing to extend."));
  const base = row.expiresAt.getTime() > now.getTime() ? row.expiresAt : now;
  const expiresAt = addDays(base, action.days);
  return ok({
    details: { grantId: row.id, days: action.days, expiresAt: expiresAt.toISOString() },
    run: async () => {
      const result = await store.setGrantExpiry(targetId, row.id, expiresAt);
      if (result.kind !== "ok") return result;
      return result.value ? done({ expiresAt: expiresAt.toISOString() }) : { kind: "error" };
    },
  });
}

async function prepare(store: AdminWriteStore, actor: Actor, targetId: string, action: UserAction, now: Date): Promise<Prep> {
  switch (action.action) {
    case "grant_feature":
    case "block_feature": {
      const kind = action.action === "grant_feature" ? "allow" : "deny";
      const expiresAt = expiryFor(now, action.expiresInDays);
      return ok({
        details: { feature: action.feature, kind, expiresAt: expiresAt?.toISOString() ?? null, reason: action.reason ?? null },
        run: async () => {
          const result = await store.insertGrant({
            userId: targetId, kind, scopeType: "feature", scopeKey: action.feature,
            expiresAt, reason: action.reason || null, grantedBy: actor.id,
          });
          return result.kind === "ok" ? done({ grantId: result.value.id }) : result;
        },
      });
    }
    case "grant_pass_days": {
      const expiresAt = addDays(now, action.days);
      return ok({
        // A plan grant. Never a payment row.
        details: { scope: "plan:premium", days: action.days, expiresAt: expiresAt.toISOString(), reason: action.reason ?? null },
        run: async () => {
          const result = await store.insertGrant({
            userId: targetId, kind: "allow", scopeType: "plan", scopeKey: "premium",
            expiresAt, reason: action.reason || null, grantedBy: actor.id,
          });
          return result.kind === "ok" ? done({ grantId: result.value.id, expiresAt: expiresAt.toISOString() }) : result;
        },
      });
    }
    case "extend_grant":
      return prepareExtend(store, targetId, action, now);
    case "revoke_grant":
      return ok({
        details: { grantId: action.grantId },
        run: async () => {
          const result = await store.revokeGrant(targetId, action.grantId, now);
          if (result.kind !== "ok") return result;
          return result.value ? done({}) : { kind: "error" };
        },
      });
    case "suspend":
    case "reactivate": {
      const suspended = action.action === "suspend";
      const reason = suspended ? action.reason || null : null;
      return ok({
        details: { reason },
        run: async () => {
          const result = await store.setSuspended(targetId, suspended, reason, actor.id);
          return result.kind === "ok" ? done({}) : result;
        },
      });
    }
    case "add_note":
      return ok({
        // The note text itself is never copied into the audit log.
        details: { noteLength: action.body.length },
        run: async () => {
          const result = await store.insertNote(targetId, actor.id, action.body);
          return result.kind === "ok" ? done({ noteId: result.value.id }) : result;
        },
      });
  }
}

async function failedAudit(store: AdminWriteStore, actor: Actor, targetId: string, action: string): Promise<void> {
  try {
    await store.insertAudit({ actorId: actor.id, action: `user.${action}.failed`, targetUserId: targetId, details: {} });
  } catch (error) {
    logRouteError("admin/audit-failed", error);
  }
}

async function checkTarget(store: AdminWriteStore, actor: Actor, targetId: string, action: UserAction): Promise<ActionResult | null> {
  const exists = await store.userExists(targetId);
  if (exists.kind === "error") return fail("failed", "Could not look up the user.");
  if (exists.kind === "ok" && !exists.value) return fail("not_found", "User not found.");
  if (!NEEDS_TARGET_CHECK.has(action.action)) return null;
  const role = await store.readRole(targetId);
  if (role.kind === "error") return fail("failed", "Could not read the user's role.");
  const targetRole = role.kind === "ok" ? role.value : null;
  const verdict = canActOnTarget(actor, { id: targetId, role: targetRole });
  if (verdict.ok) return null;
  const message = {
    self: "You cannot do this to your own account.",
    founder_target: "A founder account cannot be suspended or blocked from the panel.",
    staff_target: "Only a founder can do this to another staff member.",
  }[verdict.reason];
  return fail("forbidden", message);
}

export async function handleUserAction(
  deps: ActionDeps,
  actor: Actor,
  targetId: string,
  rawBody: unknown,
): Promise<ActionResult> {
  const { store } = deps;
  const now = (deps.now ?? (() => new Date()))();
  if (!can(actor.role, "write")) return fail("forbidden", "Your role is read-only.");
  if (!uuidSchema.safeParse(targetId).success) return fail("not_found", "User not found.");
  const parsed = userActionSchema.safeParse(rawBody);
  if (!parsed.success) return fail("invalid", "That request is not valid.");
  const action = parsed.data;

  const blocked = await checkTarget(store, actor, targetId, action);
  if (blocked) return blocked;

  const prep = await prepare(store, actor, targetId, action, now);
  if (!prep.ok) return prep.result;

  const audit = await store.insertAudit({
    actorId: actor.id, action: `user.${action.action}`, targetUserId: targetId, details: prep.value.details,
  });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was changed.");

  let outcome: Result<Record<string, unknown>>;
  try {
    outcome = await prep.value.run();
  } catch (error) {
    logRouteError("admin/user-action", error);
    outcome = { kind: "error" };
  }
  if (outcome.kind === "ok") return { ok: true, data: outcome.value };
  await failedAudit(store, actor, targetId, action.action);
  return outcome.kind === "missing" ? setupRequired() : fail("failed", "The change could not be saved.");
}
