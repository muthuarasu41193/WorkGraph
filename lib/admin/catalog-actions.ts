/**
 * Plan and feature edits. Order: permission, validation, checks, audit entry, then the change.
 * The audit entry comes first: no audit trail means no change. Missing tables refuse with the
 * "apply the SQL bundle" message. Changing a plan never touches anyone's paid period: this code
 * only writes the plan and feature tables, never profiles.
 */
import { chargeForCents } from "@/lib/plans/fallback";
import type { PlanRecord } from "@/lib/plans/types";
import { logRouteError } from "@/lib/security/log";

import type { CatalogStore, PlanPatch } from "./catalog-store";
import {
  featureActionSchema,
  planActionSchema,
  MIN_PASS_PRICE_CENTS,
  SANE_MAX_PRICE_CENTS,
  type FeatureAction,
  type PlanAction,
} from "./catalog-schemas";
import { can } from "./permissions";
import { fail, setupRequired, type ActionResult, type Result } from "./store";
import type { Actor } from "./user-actions";

export type CatalogDeps = { store: CatalogStore; onChanged?: () => void };

type Failure = Extract<ActionResult, { ok: false }>;
type Prepared = { action: string; details: Record<string, unknown>; run: () => Promise<Result<Record<string, unknown>>> };
type Prep = { ok: true; value: Prepared } | { ok: false; result: Failure };

const ok = (value: Prepared): Prep => ({ ok: true, value });
const refuse = (result: Failure): Prep => ({ ok: false, result });
const done = (value: Record<string, unknown> = {}): Result<Record<string, unknown>> => ({ kind: "ok", value });
const MAX_PREVIOUS_AMOUNTS = 20;

function readFailure(result: { kind: "ok" | "missing" | "error" }): Failure | null {
  if (result.kind === "missing") return setupRequired();
  if (result.kind === "error") return fail("failed", "Could not read the current values.");
  return null;
}

function ensureWritable(actor: Actor): Failure | null {
  return can(actor.role, "write") ? null : fail("forbidden", "Your role is read-only.");
}

async function execute(deps: CatalogDeps, actor: Actor, prepared: Prepared): Promise<ActionResult> {
  const { store } = deps;
  const audit = await store.insertAudit({ actorId: actor.id, action: prepared.action, targetUserId: null, details: prepared.details });
  if (audit.kind === "missing") return setupRequired();
  if (audit.kind === "error") return fail("failed", "Could not write the audit log, so nothing was changed.");

  let outcome: Result<Record<string, unknown>>;
  try {
    outcome = await prepared.run();
  } catch (error) {
    logRouteError("admin/catalog-action", error);
    outcome = { kind: "error" };
  }
  if (outcome.kind === "ok") {
    deps.onChanged?.();
    return { ok: true, data: outcome.value };
  }
  try {
    await store.insertAudit({ actorId: actor.id, action: `${prepared.action}.failed`, targetUserId: null, details: {} });
  } catch (error) {
    logRouteError("admin/audit-failed", error);
  }
  return outcome.kind === "missing" ? setupRequired() : fail("failed", "The change could not be saved.");
}

function highPriceFailure(priceUsdCents: number, confirmed: boolean | undefined): Failure | null {
  if (priceUsdCents <= SANE_MAX_PRICE_CENTS || confirmed) return null;
  return fail("invalid", `A price above $${SANE_MAX_PRICE_CENTS / 100} needs the confirm box ticked.`);
}

async function preparePlanCreate(store: CatalogStore, actor: Actor, action: Extract<PlanAction, { action: "create" }>): Promise<Prep> {
  const high = highPriceFailure(action.priceUsdCents, action.confirmHighPrice);
  if (high) return refuse(high);
  const existing = await store.readPlan(action.key);
  const failure = readFailure(existing);
  if (failure) return refuse(failure);
  if (existing.kind === "ok" && existing.value) return refuse(fail("conflict", "A plan with that key already exists."));
  // New plans start switched off. Turn one on once the price and wording are right.
  const plan: PlanRecord = {
    key: action.key,
    name: action.name,
    description: action.description,
    tier: "premium",
    priceUsdCents: action.priceUsdCents,
    durationDays: action.durationDays,
    visible: action.visible,
    active: false,
    sort: action.sort,
    previousAmountsPaise: [],
  };
  return ok({
    action: "plan.create",
    details: { key: plan.key, priceUsdCents: plan.priceUsdCents, durationDays: plan.durationDays, visible: plan.visible, active: false },
    run: async () => {
      const result = await store.insertPlan(plan, actor.id);
      return result.kind === "ok" ? done({ key: plan.key }) : result;
    },
  });
}

function planChanges(current: PlanRecord, action: Extract<PlanAction, { action: "update" }>): { patch: PlanPatch; changes: Record<string, { from: unknown; to: unknown }> } {
  const patch: PlanPatch = {};
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  const fields = ["name", "description", "priceUsdCents", "durationDays", "visible", "active", "sort"] as const;
  for (const field of fields) {
    const next = action[field];
    if (next === undefined || next === current[field]) continue;
    (patch as Record<string, unknown>)[field] = next;
    changes[field] = { from: current[field], to: next };
  }
  return { patch, changes };
}

async function preparePlanUpdate(store: CatalogStore, actor: Actor, action: Extract<PlanAction, { action: "update" }>): Promise<Prep> {
  const current = await store.readPlan(action.key);
  const failure = readFailure(current);
  if (failure) return refuse(failure);
  const plan = current.kind === "ok" ? current.value : null;
  if (!plan) return refuse(fail("not_found", "Plan not found."));

  const { patch, changes } = planChanges(plan, action);
  if (Object.keys(patch).length === 0) return refuse(fail("invalid", "Nothing to change."));
  if (plan.tier !== "premium" && ("priceUsdCents" in patch || "durationDays" in patch || "active" in patch)) {
    return refuse(fail("conflict", "Only Pass plans have a price, a length and a for-sale switch."));
  }
  if (patch.priceUsdCents !== undefined) {
    const high = highPriceFailure(patch.priceUsdCents, action.confirmHighPrice);
    if (high) return refuse(high);
  }

  const price = patch.priceUsdCents ?? plan.priceUsdCents;
  const duration = patch.durationDays ?? plan.durationDays;
  const active = patch.active ?? plan.active;
  if (plan.tier === "premium" && active && (price < MIN_PASS_PRICE_CENTS || !duration)) {
    return refuse(fail("invalid", `A Pass that is for sale needs a price of at least $${MIN_PASS_PRICE_CENTS / 100} and a length in days.`));
  }
  if (patch.priceUsdCents !== undefined && plan.priceUsdCents > 0) {
    // Remember what the old price charged, in both currencies, so orders opened before the edit still verify.
    const olds = [chargeForCents(plan.priceUsdCents), plan.priceUsdCents];
    const news = [chargeForCents(patch.priceUsdCents), patch.priceUsdCents];
    const kept = plan.previousAmountsPaise.filter((amount) => !news.includes(amount));
    const added = olds.filter((amount) => !news.includes(amount) && !kept.includes(amount));
    patch.previousAmountsPaise = [...kept, ...added].slice(-MAX_PREVIOUS_AMOUNTS);
  }

  return ok({
    action: "plan.update",
    details: { key: plan.key, changes },
    run: async () => {
      const result = await store.updatePlan(plan.key, patch, actor.id);
      if (result.kind !== "ok") return result;
      return result.value ? done({ key: plan.key }) : { kind: "error" };
    },
  });
}

export async function handlePlanAction(deps: CatalogDeps, actor: Actor, rawBody: unknown): Promise<ActionResult> {
  const denied = ensureWritable(actor);
  if (denied) return denied;
  const parsed = planActionSchema.safeParse(rawBody);
  if (!parsed.success) return fail("invalid", parsed.error.issues[0]?.message ?? "That request is not valid.");
  const action = parsed.data;
  const prep =
    action.action === "create" ? await preparePlanCreate(deps.store, actor, action) : await preparePlanUpdate(deps.store, actor, action);
  return prep.ok ? execute(deps, actor, prep.value) : prep.result;
}

async function prepareFeature(store: CatalogStore, actor: Actor, action: FeatureAction): Promise<Prep> {
  if (action.action === "set_limit") return prepareLimit(store, actor, action);
  const current = await store.readFeature(action.key);
  const failure = readFailure(current);
  if (failure) return refuse(failure);
  const feature = current.kind === "ok" ? current.value : null;

  if (action.action === "register") {
    if (feature) return refuse(fail("conflict", "That feature key is already registered."));
    return ok({
      action: "feature.register",
      details: { key: action.key, name: action.name },
      run: async () => {
        const result = await store.insertFeature({ key: action.key, name: action.name, description: action.description });
        return result.kind === "ok" ? done({ key: action.key }) : result;
      },
    });
  }
  if (!feature) return refuse(fail("not_found", "Feature not found."));
  const patch = action.action === "set_enabled" ? { enabled: action.enabled } : { aiCreditCost: action.cost };
  const details =
    action.action === "set_enabled"
      ? { key: feature.key, from: feature.enabled, to: action.enabled }
      : { key: feature.key, from: feature.aiCreditCost, to: action.cost };
  return ok({
    action: `feature.${action.action}`,
    details,
    run: async () => {
      const result = await store.updateFeature(feature.key, patch);
      if (result.kind !== "ok") return result;
      return result.value ? done({ key: feature.key }) : { kind: "error" };
    },
  });
}

async function prepareLimit(store: CatalogStore, actor: Actor, action: Extract<FeatureAction, { action: "set_limit" }>): Promise<Prep> {
  const [plan, feature, previous] = await Promise.all([
    store.readPlan(action.planKey),
    store.readFeature(action.featureKey),
    store.readLimit(action.planKey, action.featureKey),
  ]);
  for (const result of [plan, feature, previous]) {
    const failure = readFailure(result);
    if (failure) return refuse(failure);
  }
  if (plan.kind !== "ok" || !plan.value) return refuse(fail("not_found", "Plan not found."));
  if (feature.kind !== "ok" || !feature.value) return refuse(fail("not_found", "Feature not found."));
  return ok({
    action: "limit.set",
    details: { planKey: action.planKey, featureKey: action.featureKey, from: previous.kind === "ok" ? previous.value : null, to: action.limit },
    run: async () => {
      const result = await store.upsertLimit(action.planKey, action.featureKey, action.limit, "month", actor.id);
      return result.kind === "ok" ? done({}) : result;
    },
  });
}

export async function handleFeatureAction(deps: CatalogDeps, actor: Actor, rawBody: unknown): Promise<ActionResult> {
  const denied = ensureWritable(actor);
  if (denied) return denied;
  const parsed = featureActionSchema.safeParse(rawBody);
  if (!parsed.success) return fail("invalid", parsed.error.issues[0]?.message ?? "That request is not valid.");
  const prep = await prepareFeature(deps.store, actor, parsed.data);
  return prep.ok ? execute(deps, actor, prep.value) : prep.result;
}
