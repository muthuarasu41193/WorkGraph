/**
 * Gate for AI features. canUse() decides who may use a feature; this adds
 * (1) an atomic reserve so parallel requests cannot pass the free limit and
 * (2) a per-user daily ceiling for people with unlimited use (not the founder).
 * Before the SQL is run it falls back to count-then-record, as before.
 */
import { utcMonthWindow } from "@/lib/access/limits";
import { canUse, type Entitlement } from "@/lib/subscription/entitlements";
import type { PaidFeature } from "@/lib/subscription/features";
import { logErrorCode } from "@/lib/security/log";

import { supabaseLedger, type UsageLedger } from "./ledger";
import { countAiCalls, DEFAULT_AI_SETTINGS, supabaseAiStore, type AiStore } from "./store";

export type AiGateDeps = {
  canUseFeature?: (userId: string, feature: PaidFeature) => Promise<Entitlement>;
  ledger?: UsageLedger;
  store?: AiStore;
  now?: Date;
};

export type AiGate =
  | { ok: true; entitlement: Entitlement; commit(): Promise<void>; release(): Promise<void> }
  | { ok: false; entitlement: Entitlement };

function utcDayWindow(now: Date): { since: Date; resetsAt: Date } {
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { since, resetsAt: new Date(since.getTime() + 24 * 60 * 60 * 1000) };
}

function denied(entitlement: Entitlement, patch: Partial<Entitlement>): AiGate {
  return { ok: false, entitlement: { ...entitlement, allowed: false, ...patch } };
}

async function dailyCeilingGate(
  userId: string,
  entitlement: Entitlement,
  deps: Required<Pick<AiGateDeps, "ledger" | "store">> & { now: Date },
): Promise<AiGate | null> {
  const settings = (await deps.store.readSettings().catch(() => null)) ?? DEFAULT_AI_SETTINGS;
  const day = utcDayWindow(deps.now);
  const used = await deps.ledger.countAll(userId, day.since);
  if (used === null) {
    logErrorCode("subscription/entitlement", "usage_count_failed");
    return denied(entitlement, { reason: "unavailable", limit: settings.perUserDailyCeiling });
  }
  if (used >= settings.perUserDailyCeiling) {
    return denied(entitlement, {
      reason: "limit_reached",
      used,
      limit: settings.perUserDailyCeiling,
      resetsAt: day.resetsAt.toISOString(),
    });
  }
  return null;
}

async function record(ledger: UsageLedger, userId: string, feature: PaidFeature): Promise<void> {
  try {
    if ((await ledger.record(userId, feature)) === "error") logErrorCode("subscription/entitlement", "usage_record_failed");
  } catch {
    logErrorCode("subscription/entitlement", "usage_record_failed");
  }
}

export async function gateAiFeature(
  userId: string,
  feature: PaidFeature,
  deps: AiGateDeps = {},
): Promise<AiGate> {
  const now = deps.now ?? new Date();
  const ledger = deps.ledger ?? supabaseLedger;
  const store = deps.store ?? supabaseAiStore;
  const entitlement = await (deps.canUseFeature ?? ((id, f) => canUse(id, f)))(userId, feature);
  if (!entitlement.allowed) return { ok: false, entitlement };

  let settled = false;
  const recordLater: AiGate = {
    ok: true,
    entitlement,
    commit: async () => {
      if (settled) return;
      settled = true;
      await record(ledger, userId, feature);
    },
    release: async () => {
      settled = true;
    },
  };

  if (entitlement.limit < 0) {
    if (entitlement.tier === "founder") return recordLater;
    const blocked = await dailyCeilingGate(userId, entitlement, { ledger, store, now });
    return blocked ?? recordLater;
  }

  const reserved = await ledger.reserve(userId, feature, entitlement.limit, utcMonthWindow(now).since);
  switch (reserved.kind) {
    case "reserved":
      return {
        ok: true,
        entitlement,
        commit: async () => {
          settled = true;
        },
        release: async () => {
          if (settled) return;
          settled = true;
          await ledger.release(userId, reserved.id).catch(() => undefined);
        },
      };
    case "limit":
      return denied(entitlement, { reason: "limit_reached", used: entitlement.limit });
    case "legacy":
      return recordLater;
    case "error":
      logErrorCode("subscription/entitlement", "usage_count_failed");
      return denied(entitlement, { reason: "unavailable" });
  }
}

export type DailyAiState = "ok" | "reached" | "unavailable";

/**
 * The same daily ceiling, counted in AI calls rather than uses, for features where one use makes
 * several calls. Count then call, so parallel requests can pass it by a few.
 */
export async function dailyAiCalls(
  userId: string,
  deps: { store?: AiStore; count?: typeof countAiCalls; now?: Date } = {},
): Promise<DailyAiState> {
  const settings = (await (deps.store ?? supabaseAiStore).readSettings().catch(() => null)) ?? DEFAULT_AI_SETTINGS;
  const used = await (deps.count ?? countAiCalls)(userId, utcDayWindow(deps.now ?? new Date()).since).catch(() => null);
  if (used === null) {
    logErrorCode("subscription/entitlement", "usage_count_failed");
    return "unavailable";
  }
  return used >= settings.perUserDailyCeiling ? "reached" : "ok";
}
