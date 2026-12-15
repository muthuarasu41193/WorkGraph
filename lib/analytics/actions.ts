/**
 * Writes for the business dashboard: the cost assumptions (founder only) and the aggregate CSV export
 * (founder and admin). Order: permission, validation, current values, audit entry, then the change.
 * The audit entry comes first: no audit trail means no change. Missing tables refuse with the
 * "apply the SQL bundle" message.
 */
import { can } from "@/lib/admin/permissions";
import { fail, setupRequired, type ActionResult, type AuditEntry, type Result } from "@/lib/admin/store";
import type { Actor } from "@/lib/admin/user-actions";
import { logRouteError } from "@/lib/security/log";

import { assumptionsSchema, type Assumptions } from "./assumptions";
import type { AnalyticsView } from "./build";
import { analyticsCsv } from "./export";

export interface AnalyticsStore {
  readAssumptions(): Promise<Result<Assumptions | null>>;
  writeAssumptions(values: Assumptions, actorId: string): Promise<Result<null>>;
  insertAudit(entry: AuditEntry): Promise<Result<null>>;
}

type Failure = Extract<ActionResult, { ok: false }>;

export async function handleAssumptionsUpdate(deps: { store: AnalyticsStore }, actor: Actor, body: unknown): Promise<ActionResult> {
  const { store } = deps;
  // Only the founder edits what every estimate rests on.
  if (actor.role !== "founder") return fail("forbidden", "Only the founder can change the cost assumptions.");
  const parsed = assumptionsSchema.safeParse(body);
  if (!parsed.success) return fail("invalid", "Check the numbers: fee 0 to 20 percent, fixed fee 0 to 1000 rupees, rate 1 to 1000.");

  const current = await store.readAssumptions();
  if (current.kind === "missing") return setupRequired();
  if (current.kind === "error") return fail("failed", "Could not read the current values.");

  const audit = await store.insertAudit({
    actorId: actor.id,
    action: "analytics.assumptions_update",
    targetUserId: null,
    details: { from: current.value, to: parsed.data },
  });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was changed.");

  let written: Result<null>;
  try {
    written = await store.writeAssumptions(parsed.data, actor.id);
  } catch (error) {
    logRouteError("admin/analytics-assumptions", error);
    written = { kind: "error" };
  }
  if (written.kind === "ok") return { ok: true, data: { values: parsed.data } };
  try {
    await store.insertAudit({ actorId: actor.id, action: "analytics.assumptions_update.failed", targetUserId: null, details: {} });
  } catch (error) {
    logRouteError("admin/analytics-audit-failed", error);
  }
  return written.kind === "missing" ? setupRequired() : fail("failed", "The change could not be saved.");
}

export type ExportDeps = { store: Pick<AnalyticsStore, "insertAudit">; load: () => Promise<AnalyticsView> };

/** Aggregates only: no per-user rows, no emails. Founder and admin. The export is audited before any data is read. */
export async function handleAnalyticsExport(deps: ExportDeps, actor: Actor): Promise<{ ok: true; csv: string } | Failure> {
  if (!can(actor.role, "export")) return fail("forbidden", "Your role cannot export.");
  const audit = await deps.store.insertAudit({ actorId: actor.id, action: "analytics.export", targetUserId: null, details: { kind: "aggregates" } });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was exported.");
  try {
    return { ok: true, csv: analyticsCsv(await deps.load()) };
  } catch (error) {
    logRouteError("admin/analytics-export", error);
    return fail("failed", "Could not build the export.");
  }
}
