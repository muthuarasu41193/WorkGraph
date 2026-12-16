import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { chargeForCents, fallbackPlans } from "../../plans/fallback.ts";
import type { PlanRecord } from "../../plans/types.ts";
import { handleFeatureAction, handlePlanAction } from "../catalog-actions.ts";
import type { CatalogStore, FeatureRecord } from "../catalog-store.ts";
import type { AuditEntry, Result } from "../store.ts";

const FOUNDER = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "founder" as const };
const ADMIN = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", role: "admin" as const };
const SUPPORT = { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", role: "support" as const };

const ok = <T,>(value: T): Result<T> => ({ kind: "ok", value });

type State = {
  plans: Map<string, PlanRecord>;
  features: Map<string, FeatureRecord>;
  limits: Map<string, number>;
  audit: AuditEntry[];
  missing: Set<"plans" | "features" | "limits" | "audit">;
  failWrites: boolean;
  profileWrites: number;
};

function freshState(): State {
  return {
    plans: new Map(fallbackPlans().map((p) => [p.key, p])),
    features: new Map(["cover_letter", "tailoring"].map((key) => [key, { key, name: key, description: "", enabled: true, aiCreditCost: 0 }])),
    limits: new Map([["free:cover_letter", 3]]),
    audit: [],
    missing: new Set(),
    failWrites: false,
    profileWrites: 0,
  };
}

function store(state: State): CatalogStore {
  const guard = <T,>(table: "plans" | "features" | "limits", write: boolean, run: () => Result<T>): Result<T> => {
    if (state.missing.has(table)) return { kind: "missing" };
    if (write && state.failWrites) return { kind: "error" };
    return run();
  };
  return {
    insertAudit: async (entry) => {
      if (state.missing.has("audit")) return { kind: "missing" };
      state.audit.push(entry);
      return ok(null);
    },
    readPlan: async (key) => guard("plans", false, () => ok(state.plans.get(key) ?? null)),
    insertPlan: async (plan) => guard("plans", true, () => { state.plans.set(plan.key, plan); return ok(null); }),
    updatePlan: async (key, patch) =>
      guard("plans", true, () => {
        const current = state.plans.get(key);
        if (!current) return ok(false);
        state.plans.set(key, { ...current, ...patch });
        return ok(true);
      }),
    readFeature: async (key) => guard("features", false, () => ok(state.features.get(key) ?? null)),
    insertFeature: async (f) => guard("features", true, () => { state.features.set(f.key, { ...f, enabled: true, aiCreditCost: 0 }); return ok(null); }),
    updateFeature: async (key, patch) =>
      guard("features", true, () => {
        const current = state.features.get(key);
        if (!current) return ok(false);
        state.features.set(key, { ...current, ...patch });
        return ok(true);
      }),
    readLimit: async (plan, feature) => guard("limits", false, () => ok(state.limits.get(`${plan}:${feature}`) ?? null)),
    upsertLimit: async (plan, feature, limit) => guard("limits", true, () => { state.limits.set(`${plan}:${feature}`, limit); return ok(null); }),
  };
}

function setup() {
  const state = freshState();
  let changed = 0;
  const deps = { store: store(state), onChanged: () => { changed += 1; } };
  return { state, deps, changed: () => changed };
}

const price = (key: string, priceUsdCents: number, extra: Record<string, unknown> = {}) => ({ action: "update", key, priceUsdCents, ...extra });

describe("who can edit", () => {
  const bodies: [string, unknown][] = [
    ["plan", { action: "update", key: "pass_30", name: "New name" }],
    ["plan", { action: "create", key: "pass_14", name: "Pass 14", priceUsdCents: 299, durationDays: 14 }],
    ["feature", { action: "set_enabled", key: "tailoring", enabled: false }],
    ["feature", { action: "register", key: "interview_coach", name: "Interview coach" }],
    ["feature", { action: "set_limit", planKey: "free", featureKey: "cover_letter", limit: 4 }],
  ];
  for (const [kind, body] of bodies) {
    const run = (deps: ReturnType<typeof setup>["deps"], actor: typeof FOUNDER | typeof ADMIN | typeof SUPPORT) =>
      kind === "plan" ? handlePlanAction(deps, actor, body) : handleFeatureAction(deps, actor, body);
    it(`support is refused (403) and nothing is written: ${JSON.stringify(body)}`, async () => {
      const { state, deps, changed } = setup();
      const before = JSON.stringify([...state.plans], (_k, v) => v);
      const result = await run(deps, SUPPORT);
      assert.equal(!result.ok && result.status, 403);
      assert.equal(state.audit.length, 0);
      assert.equal(changed(), 0);
      assert.equal(JSON.stringify([...state.plans]), before);
    });
    it(`founder and admin succeed and every edit is audited: ${JSON.stringify(body)}`, async () => {
      for (const actor of [FOUNDER, ADMIN]) {
        const { state, deps, changed } = setup();
        const result = await run(deps, actor);
        assert.equal(result.ok, true, JSON.stringify(result));
        assert.equal(state.audit.length, 1);
        assert.equal(state.audit[0].actorId, actor.id);
        assert.equal(state.audit[0].targetUserId, null);
        assert.equal(changed(), 1);
      }
    });
  }
});

describe("plan edits", () => {
  it("a price change is recorded, remembers the old rupee amount, and never writes to profiles", async () => {
    const { state, deps } = setup();
    const result = await handlePlanAction(deps, ADMIN, price("pass_30", 599));
    assert.equal(result.ok, true);
    const plan = state.plans.get("pass_30");
    assert.equal(plan?.priceUsdCents, 599);
    assert.ok(plan?.previousAmountsPaise.includes(chargeForCents(399)));
    assert.ok(plan?.previousAmountsPaise.includes(399), "the old dollar charge stays accepted too");
    assert.deepEqual(state.audit[0].details, { key: "pass_30", changes: { priceUsdCents: { from: 399, to: 599 } } });
    assert.equal(state.profileWrites, 0);
  });

  it("an audit failure means no change", async () => {
    const { state, deps } = setup();
    state.missing.add("audit");
    const result = await handlePlanAction(deps, ADMIN, price("pass_30", 599));
    assert.equal(!result.ok && result.code, "setup_required");
    assert.equal(state.plans.get("pass_30")?.priceUsdCents, 399);
  });

  it("a failed write adds a .failed audit entry and reports an error", async () => {
    const { state, deps, changed } = setup();
    state.failWrites = true;
    const result = await handlePlanAction(deps, ADMIN, price("pass_30", 599));
    assert.equal(!result.ok && result.status, 500);
    assert.deepEqual(state.audit.map((a) => a.action), ["plan.update", "plan.update.failed"]);
    assert.equal(changed(), 0);
  });

  it("validates: bad keys, negative or fractional prices, huge prices, extra keys and wrong types", async () => {
    const { state, deps } = setup();
    for (const body of [
      { action: "update", key: "Pass 30", name: "x" },
      price("pass_30", -5),
      price("pass_30", 3.5),
      price("pass_30", 100_001, { confirmHighPrice: true }),
      { action: "update", key: "pass_30", tier: "free" },
      { action: "update", key: "pass_30", name: "" },
      { action: "update", key: "pass_30", durationDays: 0 },
      { action: "create", key: "bad key", name: "x", priceUsdCents: 500, durationDays: 10 },
      { action: "create", key: "cheap", name: "x", priceUsdCents: 0, durationDays: 10 },
      { action: "delete", key: "pass_30" },
      null,
    ]) {
      const result = await handlePlanAction(deps, ADMIN, body);
      assert.equal(!result.ok && result.status, 400, JSON.stringify(body));
    }
    assert.equal(state.audit.length, 0);
  });

  it("a price above the sane maximum needs the confirm flag", async () => {
    const { state, deps } = setup();
    const refused = await handlePlanAction(deps, ADMIN, price("pass_30", 20_000));
    assert.equal(!refused.ok && refused.status, 400);
    assert.equal(state.plans.get("pass_30")?.priceUsdCents, 399);
    const accepted = await handlePlanAction(deps, ADMIN, price("pass_30", 20_000, { confirmHighPrice: true }));
    assert.equal(accepted.ok, true);
    assert.equal(state.plans.get("pass_30")?.priceUsdCents, 20_000);
  });

  it("creating a plan starts it switched off and refuses a key that exists", async () => {
    const { state, deps } = setup();
    const created = await handlePlanAction(deps, ADMIN, { action: "create", key: "pass_14", name: "Pass 14", priceUsdCents: 299, durationDays: 14 });
    assert.equal(created.ok, true);
    const plan = state.plans.get("pass_14");
    assert.deepEqual([plan?.tier, plan?.active, plan?.durationDays], ["premium", false, 14]);
    const again = await handlePlanAction(deps, ADMIN, { action: "create", key: "pass_14", name: "x", priceUsdCents: 299, durationDays: 14 });
    assert.equal(!again.ok && again.status, 409);
  });

  it("the free and pro plans cannot get a price, a length or a for-sale switch", async () => {
    const { state, deps } = setup();
    for (const body of [price("free", 500), { action: "update", key: "pro", active: true }, { action: "update", key: "free", durationDays: 30 }]) {
      const result = await handlePlanAction(deps, ADMIN, body);
      assert.equal(!result.ok && result.status, 409, JSON.stringify(body));
    }
    assert.equal(state.audit.length, 0);
    const rename = await handlePlanAction(deps, ADMIN, { action: "update", key: "free", name: "Starter", visible: false });
    assert.equal(rename.ok, true);
  });

  it("a Pass cannot be put on sale without a real price", async () => {
    const { state, deps } = setup();
    state.plans.set("pass_x", { ...fallbackPlans()[1], key: "pass_x", priceUsdCents: 100, active: false });
    const result = await handlePlanAction(deps, ADMIN, { action: "update", key: "pass_x", priceUsdCents: 50, active: true });
    assert.equal(!result.ok && result.status, 400);
  });

  it("reports unknown plans, empty edits, and missing tables without pretending to succeed", async () => {
    const { state, deps } = setup();
    assert.equal(((await handlePlanAction(deps, ADMIN, { action: "update", key: "nope", name: "x" })) as { status?: number }).status, 404);
    assert.equal(((await handlePlanAction(deps, ADMIN, { action: "update", key: "pass_30" })) as { status?: number }).status, 400);
    state.missing.add("plans");
    const legacy = await handlePlanAction(deps, ADMIN, price("pass_30", 599));
    assert.equal(!legacy.ok && legacy.code, "setup_required");
    assert.equal(!legacy.ok && legacy.status, 503);
    assert.equal(state.audit.length, 0);
  });
});

describe("feature edits", () => {
  it("registering a feature key creates a catalog row only: no limits, no plan changes", async () => {
    const { state, deps } = setup();
    const limitsBefore = state.limits.size;
    const result = await handleFeatureAction(deps, ADMIN, { action: "register", key: "interview_coach", name: "Interview coach" });
    assert.equal(result.ok, true);
    assert.equal(state.features.get("interview_coach")?.enabled, true);
    assert.equal(state.limits.size, limitsBefore);
    assert.equal(state.audit[0].action, "feature.register");
  });

  it("validates feature keys as slugs and refuses duplicates", async () => {
    const { state, deps } = setup();
    for (const key of ["Interview Coach", "1abc", "a", "x".repeat(65), "drop;table", "../etc"]) {
      const result = await handleFeatureAction(deps, ADMIN, { action: "register", key, name: "x" });
      assert.equal(!result.ok && result.status, 400, key);
    }
    const dup = await handleFeatureAction(deps, ADMIN, { action: "register", key: "tailoring", name: "x" });
    assert.equal(!dup.ok && dup.status, 409);
    assert.equal(state.audit.length, 0);
  });

  it("switches a feature off and on, and sets the credit cost within bounds", async () => {
    const { state, deps } = setup();
    await handleFeatureAction(deps, ADMIN, { action: "set_enabled", key: "tailoring", enabled: false });
    assert.equal(state.features.get("tailoring")?.enabled, false);
    await handleFeatureAction(deps, ADMIN, { action: "set_credit_cost", key: "tailoring", cost: 3 });
    assert.equal(state.features.get("tailoring")?.aiCreditCost, 3);
    for (const cost of [-1, 1001, 1.5]) {
      const result = await handleFeatureAction(deps, ADMIN, { action: "set_credit_cost", key: "tailoring", cost });
      assert.equal(!result.ok && result.status, 400);
    }
    const missing = await handleFeatureAction(deps, ADMIN, { action: "set_enabled", key: "nothing_here", enabled: false });
    assert.equal(!missing.ok && missing.status, 404);
  });

  it("sets limits within bounds and records the old and new value", async () => {
    const { state, deps } = setup();
    const result = await handleFeatureAction(deps, ADMIN, { action: "set_limit", planKey: "free", featureKey: "cover_letter", limit: 5 });
    assert.equal(result.ok, true);
    assert.equal(state.limits.get("free:cover_letter"), 5);
    assert.deepEqual(state.audit[0].details, { planKey: "free", featureKey: "cover_letter", from: 3, to: 5 });
    for (const limit of [-2, 1_000_001, 2.5]) {
      const bad = await handleFeatureAction(deps, ADMIN, { action: "set_limit", planKey: "free", featureKey: "cover_letter", limit });
      assert.equal(!bad.ok && bad.status, 400, String(limit));
    }
    const unknownPlan = await handleFeatureAction(deps, ADMIN, { action: "set_limit", planKey: "ghost", featureKey: "cover_letter", limit: 1 });
    assert.equal(!unknownPlan.ok && unknownPlan.status, 404);
  });

  it("refuses with the setup message while tables are missing", async () => {
    for (const table of ["features", "limits", "plans"] as const) {
      const { state, deps } = setup();
      state.missing.add(table);
      const body = table === "features" ? { action: "set_enabled", key: "tailoring", enabled: false } : { action: "set_limit", planKey: "free", featureKey: "cover_letter", limit: 4 };
      const result = await handleFeatureAction(deps, ADMIN, body);
      assert.equal(!result.ok && result.code, "setup_required", table);
      assert.equal(state.audit.length, 0);
    }
  });
});
