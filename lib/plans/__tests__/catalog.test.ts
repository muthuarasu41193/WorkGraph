import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PASS_PLANS } from "../../billing/plans.ts";
import { LIMITS } from "../../subscription/index.ts";
import { createCatalogReader } from "../catalog.ts";
import { fallbackCatalog } from "../fallback.ts";
import { limitsForFeature } from "../limits.ts";
import { buildPricingView, getPricingView } from "../pricing-view.ts";
import type { PlanStore, PlanTables } from "../store.ts";
import type { Catalog } from "../types.ts";

const database = (patch: (tables: PlanTables) => PlanTables = (t) => t): Catalog => {
  const base = fallbackCatalog();
  return { source: "database", ...patch({ plans: base.plans, limits: base.limits }) };
};

describe("the built-in catalog mirrors the constants", () => {
  it("has the Pass prices, lengths and free limits the code had before", () => {
    const catalog = fallbackCatalog();
    for (const id of ["pass_30", "pass_90"] as const) {
      const plan = catalog.plans.find((p) => p.key === id);
      assert.equal(plan?.priceInr, PASS_PLANS[id].basePaise / 100);
      assert.equal(plan?.durationDays, PASS_PLANS[id].days);
    }
    const cover = limitsForFeature(catalog, "cover_letter");
    assert.equal(cover.free, LIMITS.free.coverLettersPerMonth);
    assert.deepEqual(cover.paid, { premium: -1, pro: -1 });
    assert.equal(limitsForFeature(catalog, "talent_intelligence").free, LIMITS.free.talentIntelligencePerMonth);
  });
});

describe("limitsForFeature", () => {
  it("reads the free cap from the free plan row", () => {
    const catalog = database((t) => ({ ...t, limits: t.limits.map((r) => (r.planKey === "free" && r.featureKey === "cover_letter" ? { ...r, limit: 7 } : r)) }));
    assert.equal(limitsForFeature(catalog, "cover_letter").free, 7);
    assert.equal(limitsForFeature(catalog, "tailoring").free, 2);
  });

  it("uses the built-in value when a plan has no row for the feature", () => {
    const catalog = database((t) => ({ ...t, limits: t.limits.filter((r) => r.featureKey !== "ats_score") }));
    assert.equal(limitsForFeature(catalog, "ats_score").free, LIMITS.free.atsScoresPerMonth);
  });

  it("takes the most generous cap across Pass plans, and unlimited beats a number", () => {
    const capped = database((t) => ({
      ...t,
      limits: t.limits.map((r) => (r.planKey === "pass_30" && r.featureKey === "cover_letter" ? { ...r, limit: 40 } : r)),
    }));
    assert.equal(limitsForFeature(capped, "cover_letter").paid.premium, -1);
    const both = database((t) => ({
      ...t,
      limits: t.limits.map((r) => (r.planKey.startsWith("pass_") && r.featureKey === "cover_letter" ? { ...r, limit: r.planKey === "pass_30" ? 40 : 60 } : r)),
    }));
    assert.equal(limitsForFeature(both, "cover_letter").paid.premium, 60);
  });

  it("ignores rows for a period the gate does not enforce", () => {
    const catalog = database((t) => ({ ...t, limits: t.limits.map((r) => (r.planKey === "free" && r.featureKey === "cover_letter" ? { ...r, limit: 99, period: "day" as const } : r)) }));
    assert.equal(limitsForFeature(catalog, "cover_letter").free, LIMITS.free.coverLettersPerMonth);
  });
});

describe("catalog reader", () => {
  const tables = (): PlanTables => ({ plans: fallbackCatalog().plans, limits: fallbackCatalog().limits });

  it("uses the built-in catalog while the tables are missing", async () => {
    const reader = createCatalogReader({ store: { readTables: async () => ({ kind: "missing" }) } });
    const result = await reader.read();
    assert.equal(result.kind === "ok" && result.value.source, "constants");
  });

  it("caches for the TTL, then reads again, and invalidate forces a read", async () => {
    let reads = 0;
    let clock = 0;
    const store: PlanStore = { readTables: async () => { reads += 1; return { kind: "ok", value: tables() }; } };
    const reader = createCatalogReader({ store, ttlMs: 1000, now: () => clock });
    await reader.read();
    await reader.read();
    assert.equal(reads, 1);
    clock = 1500;
    await reader.read();
    assert.equal(reads, 2);
    reader.invalidate();
    await reader.read();
    assert.equal(reads, 3);
  });

  it("serves the last good copy on a real failure, and reports an error when there is none", async () => {
    let fail = false;
    let clock = 0;
    const store: PlanStore = { readTables: async () => (fail ? { kind: "error" } : { kind: "ok", value: tables() }) };
    const reader = createCatalogReader({ store, ttlMs: 10, now: () => clock });
    assert.equal((await reader.read()).kind, "ok");
    fail = true;
    clock = 100;
    assert.equal((await reader.read()).kind, "ok");
    const cold = createCatalogReader({ store });
    assert.equal((await cold.read()).kind, "error");
  });

  it("treats a throwing store as an error", async () => {
    const reader = createCatalogReader({ store: { readTables: async () => { throw new Error("boom"); } } });
    assert.equal((await reader.read()).kind, "error");
  });
});

describe("pricing view", () => {
  it("shows the plans, prices and limits that were shown before when nothing is edited", () => {
    const view = buildPricingView(fallbackCatalog());
    assert.deepEqual(view.passes.map((p) => [p.id, p.days, p.basePaise, p.amountPaise]), [
      ["pass_30", 30, 49900, PASS_PLANS.pass_30.amountPaise],
      ["pass_90", 90, 99900, PASS_PLANS.pass_90.amountPaise],
    ]);
    assert.equal(view.free?.coverLettersPerMonth, 3);
    assert.equal(view.free?.tailoringPerMonth, 2);
    assert.equal(view.passes[0].coverLettersPerMonth, -1);
    assert.equal(view.pro?.coverLettersPerMonth, -1);
  });

  it("follows an edited price and hides plans that are off or hidden", () => {
    const catalog = database((t) => ({
      ...t,
      plans: t.plans.map((p) => (p.key === "pass_30" ? { ...p, priceInr: 799 } : p.key === "pass_90" ? { ...p, active: false } : p)),
    }));
    const view = buildPricingView(catalog);
    assert.deepEqual(view.passes.map((p) => [p.id, p.basePaise]), [["pass_30", 79900]]);
    const hidden = buildPricingView(database((t) => ({ ...t, plans: t.plans.map((p) => (p.key === "pro" ? { ...p, visible: false } : p)) })));
    assert.equal(hidden.pro, null);
  });

  it("falls back to the built-in plans when the catalog cannot be read", async () => {
    const view = await getPricingView(async () => ({ kind: "error" }));
    assert.equal(view.passes.length, 2);
    const thrown = await getPricingView(async () => { throw new Error("x"); });
    assert.equal(thrown.passes[0].basePaise, 49900);
  });
});
