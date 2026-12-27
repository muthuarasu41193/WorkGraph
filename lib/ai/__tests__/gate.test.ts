import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { gateAiFeature, dailyAiCalls } from "../gate.ts";
import type { ReserveResult, UsageLedger } from "../ledger.ts";
import type { AiStore } from "../store.ts";
import type { Entitlement } from "../../subscription/entitlements.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-15T12:00:00Z");

const entitlement = (patch: Partial<Entitlement> = {}): Entitlement => ({
  allowed: true, used: 0, limit: 20, resetsAt: "2027-01-01T00:00:00.000Z", tier: "free", reason: "ok", ...patch,
});

function setup(options: {
  entitlement?: Entitlement;
  reserve?: ReserveResult;
  countAll?: number | null;
  settings?: { monthlyBudgetUsd: number; perUserDailyCeiling: number; alertThresholdPct: number } | null;
}) {
  const calls = { recorded: [] as string[], released: [] as string[], reserved: [] as number[] };
  const ledger: UsageLedger = {
    reserve: async (_u, _f, limit) => {
      calls.reserved.push(limit);
      return options.reserve ?? { kind: "reserved", id: "row-1" };
    },
    record: async (_u, f) => (calls.recorded.push(f), "ok"),
    release: async (_u, id) => void calls.released.push(id),
    countAll: async () => (options.countAll === undefined ? 0 : options.countAll),
  };
  const store: AiStore = {
    insertUsage: async () => undefined, readPricing: async () => null, readMonthSpend: async () => null,
    readSettings: async () => options.settings ?? null,
  };
  const gate = () =>
    gateAiFeature(USER, "ats_score", { canUseFeature: async () => options.entitlement ?? entitlement(), ledger, store, now: NOW });
  return { gate, calls };
}

describe("gateAiFeature", () => {
  it("passes canUse denials straight through", async () => {
    const { gate, calls } = setup({ entitlement: entitlement({ allowed: false, reason: "limit_reached", used: 20 }) });
    const result = await gate();
    assert.equal(result.ok, false);
    assert.equal(result.entitlement.reason, "limit_reached");
    assert.deepEqual(calls.reserved, []);
  });

  it("reserves one free use atomically at the free limit and can release it", async () => {
    const { gate, calls } = setup({});
    const result = await gate();
    assert.equal(result.ok, true);
    assert.deepEqual(calls.reserved, [20]);
    if (result.ok) {
      await result.commit();
      assert.deepEqual(calls.recorded, []);
      await result.release();
      assert.deepEqual(calls.released, [], "a committed use is not given back");
    }
    const second = await gate();
    if (second.ok) {
      await second.release();
      await second.release();
      assert.deepEqual(calls.released, ["row-1"], "released once");
    }
  });

  it("denies with limit_reached when another request took the last use", async () => {
    const { gate } = setup({ reserve: { kind: "limit" } });
    const result = await gate();
    assert.equal(result.ok, false);
    assert.equal(result.entitlement.reason, "limit_reached");
    assert.equal(result.entitlement.used, 20);
  });

  it("falls back to count-then-record when the reserve function is missing (legacy mode)", async () => {
    const { gate, calls } = setup({ reserve: { kind: "legacy" } });
    const result = await gate();
    assert.equal(result.ok, true);
    if (result.ok) {
      await result.commit();
      await result.release();
    }
    assert.deepEqual(calls.recorded, ["ats_score"]);
    assert.deepEqual(calls.released, []);
  });

  it("denies on a real reserve failure", async () => {
    const { gate } = setup({ reserve: { kind: "error" } });
    const result = await gate();
    assert.equal(result.ok, false);
    assert.equal(result.entitlement.reason, "unavailable");
  });

  it("founder is not limited, not reserved, but is recorded", async () => {
    const { gate, calls } = setup({ entitlement: entitlement({ limit: -1, tier: "founder" }), countAll: 100000 });
    const result = await gate();
    assert.equal(result.ok, true);
    if (result.ok) await result.commit();
    assert.deepEqual(calls.reserved, []);
    assert.deepEqual(calls.recorded, ["ats_score"]);
  });

  it("paid users hit the daily ceiling from settings, with a default when settings are missing", async () => {
    const paid = entitlement({ limit: -1, tier: "premium" });
    const atCeiling = await setup({ entitlement: paid, countAll: 50, settings: { monthlyBudgetUsd: 1, perUserDailyCeiling: 50, alertThresholdPct: 80 } }).gate();
    assert.equal(atCeiling.ok, false);
    assert.equal(atCeiling.entitlement.reason, "limit_reached");
    assert.equal(atCeiling.entitlement.limit, 50);
    assert.equal(atCeiling.entitlement.resetsAt, "2026-12-16T00:00:00.000Z");
    const below = await setup({ entitlement: paid, countAll: 49, settings: { monthlyBudgetUsd: 1, perUserDailyCeiling: 50, alertThresholdPct: 80 } }).gate();
    assert.equal(below.ok, true);
    const defaulted = await setup({ entitlement: paid, countAll: 150 }).gate();
    assert.equal(defaulted.ok, false);
  });

  it("denies a paid user when today's usage cannot be counted", async () => {
    const result = await setup({ entitlement: entitlement({ limit: -1, tier: "premium" }), countAll: null }).gate();
    assert.equal(result.ok, false);
    assert.equal(result.entitlement.reason, "unavailable");
  });
});

describe("daily ceiling in AI calls", () => {
  const store = {
    readSettings: async () => ({ monthlyBudgetUsd: 1, perUserDailyCeiling: 50, alertThresholdPct: 80 }),
    insertUsage: async () => {},
    readPricing: async () => null,
    readMonthSpend: async () => null,
  };
  const now = new Date("2026-12-27T15:00:00Z");

  it("allows below the ceiling, counting from UTC midnight", async () => {
    let since = "";
    const state = await dailyAiCalls("u1", {
      store,
      now,
      count: async (_user, from) => {
        since = from.toISOString();
        return 49;
      },
    });
    assert.equal(state, "ok");
    assert.equal(since, "2026-12-27T00:00:00.000Z");
  });

  it("stops at the ceiling and when the count fails", async () => {
    assert.equal(await dailyAiCalls("u1", { store, now, count: async () => 50 }), "reached");
    assert.equal(await dailyAiCalls("u1", { store, now, count: async () => null }), "unavailable");
  });
});
