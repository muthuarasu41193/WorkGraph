import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fallbackCatalog } from "../../plans/fallback.ts";
import type { Catalog } from "../../plans/types.ts";
import { canUse } from "../../subscription/entitlements.ts";
import { decideAccess } from "../decide.ts";
import type { AccessGrant, AccessInputs } from "../types.ts";
import { fakeDb } from "./helpers/fake-db.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-15T12:00:00.000Z");
const FREE = { tier: "free" as const, isActive: false };
const PASS = { tier: "premium" as const, isActive: true, expiresAt: new Date("2027-01-30T00:00:00Z") };

function inputs(overrides: Partial<AccessInputs> = {}): AccessInputs {
  return {
    now: NOW,
    feature: "cover_letter",
    knownFeature: true,
    accessReadable: true,
    suspended: false,
    isFounder: false,
    featureEnabled: true,
    grants: [],
    subscription: { tier: "premium", isActive: true, readFailed: false },
    freeLimit: 3,
    used: 0,
    ...overrides,
  };
}

function edited(patch: (c: Catalog) => Catalog): () => Promise<{ kind: "ok"; value: Catalog }> {
  const base: Catalog = { ...fallbackCatalog(), source: "database" };
  return async () => ({ kind: "ok", value: patch(base) });
}

function setLimit(plan: string, feature: string, limit: number) {
  return (c: Catalog): Catalog => ({ ...c, limits: c.limits.map((r) => (r.planKey === plan && r.featureKey === feature ? { ...r, limit } : r)) });
}

describe("decideAccess with plan caps", () => {
  it("a paid plan with no cap is unlimited, as before", () => {
    const d = decideAccess(inputs());
    assert.equal(d.allowed, true);
    assert.equal(d.limit, -1);
    assert.equal(d.needsUsage, false);
  });

  it("a capped paid plan asks for usage, then allows under the cap and denies at it", () => {
    const capped = { paidLimits: { premium: 10, pro: -1 } };
    assert.equal(decideAccess(inputs({ ...capped, used: null })).needsUsage, true);
    const under = decideAccess(inputs({ ...capped, used: 9 }));
    assert.deepEqual([under.allowed, under.limit, under.used, under.tier], [true, 10, 9, "premium"]);
    const over = decideAccess(inputs({ ...capped, used: 10 }));
    assert.deepEqual([over.allowed, over.reason, over.limit, over.tier], [false, "limit_reached", 10, "premium"]);
  });

  it("a paid cap of 0 means the feature is not on the plan", () => {
    const d = decideAccess(inputs({ paidLimits: { premium: 0, pro: -1 } }));
    assert.deepEqual([d.allowed, d.reason], [false, "limit_reached"]);
  });

  it("the founder and a feature grant ignore plan caps; a complimentary Pass grant obeys them", () => {
    const capped = { paidLimits: { premium: 0, pro: 0 }, subscription: { tier: "free" as const, isActive: false, readFailed: false } };
    assert.equal(decideAccess(inputs({ ...capped, isFounder: true })).allowed, true);
    const feature: AccessGrant = { kind: "allow", scopeType: "feature", scopeKey: "cover_letter", expiresAt: null, revokedAt: null };
    assert.equal(decideAccess(inputs({ ...capped, grants: [feature] })).allowed, true);
    const plan: AccessGrant = { ...feature, scopeType: "plan", scopeKey: "premium" };
    assert.equal(decideAccess(inputs({ ...capped, grants: [plan] })).allowed, false);
  });

  it("an unlimited free plan (-1) allows without counting", () => {
    const d = decideAccess(inputs({ subscription: { tier: "free", isActive: false, readFailed: false }, freeLimit: -1, used: null }));
    assert.equal(d.allowed, true);
    assert.equal(d.needsUsage, false);
  });
});

function deps(readCatalog?: () => Promise<{ kind: "ok"; value: Catalog } | { kind: "error" } | { kind: "missing" }>, extra: { sub?: typeof FREE | typeof PASS; used?: number } = {}) {
  return {
    now: NOW,
    db: fakeDb(),
    adminListConfigured: () => false,
    readSubscription: async () => extra.sub ?? FREE,
    countUsage: async () => extra.used ?? 0,
    ...(readCatalog ? { readCatalog } : {}),
  };
}

describe("canUse reads limits from the plan tables", () => {
  it("uses the free cap saved in the plan table", async () => {
    const read = edited(setLimit("free", "cover_letter", 5));
    const four = await canUse(USER, "cover_letter", deps(read, { used: 4 }));
    assert.deepEqual([four.allowed, four.limit], [true, 5]);
    const five = await canUse(USER, "cover_letter", deps(read, { used: 5 }));
    assert.deepEqual([five.allowed, five.reason], [false, "limit_reached"]);
  });

  it("lowering a limit takes effect for people who are already above it", async () => {
    const result = await canUse(USER, "cover_letter", deps(edited(setLimit("free", "cover_letter", 1)), { used: 2 }));
    assert.equal(result.allowed, false);
    assert.equal(result.reason, "limit_reached");
  });

  it("applies a Pass cap to a Pass holder and reports it", async () => {
    const read = edited((c) => setLimit("pass_90", "cover_letter", 25)(setLimit("pass_30", "cover_letter", 25)(c)));
    const under = await canUse(USER, "cover_letter", deps(read, { sub: PASS, used: 24 }));
    assert.deepEqual([under.allowed, under.limit, under.tier], [true, 25, "premium"]);
    const over = await canUse(USER, "cover_letter", deps(read, { sub: PASS, used: 25 }));
    assert.deepEqual([over.allowed, over.reason], [false, "limit_reached"]);
  });

  it("changing a plan does not end a Pass: an active Pass holder stays allowed", async () => {
    const read = edited((c) => ({ ...c, plans: c.plans.map((p) => (p.key.startsWith("pass_") ? { ...p, active: false, visible: false, priceUsdCents: 99999 } : p)) }));
    const result = await canUse(USER, "tailoring", deps(read, { sub: PASS }));
    assert.deepEqual([result.allowed, result.limit], [true, -1]);
  });

  it("missing plan tables behave exactly as before (the built-in limits)", async () => {
    const missing = async () => ({ kind: "ok" as const, value: fallbackCatalog() });
    const result = await canUse(USER, "cover_letter", deps(missing as never, { used: 2 }));
    assert.deepEqual([result.allowed, result.limit], [true, 3]);
    const pass = await canUse(USER, "cover_letter", deps(missing as never, { sub: PASS }));
    assert.deepEqual([pass.allowed, pass.limit], [true, -1]);
  });

  it("a real failure reading the plan tables denies instead of opening or closing the quota silently", async () => {
    const result = await canUse(USER, "cover_letter", deps((async () => ({ kind: "error" })) as never));
    assert.deepEqual([result.allowed, result.reason], [false, "unavailable"]);
    const thrown = await canUse(USER, "cover_letter", deps((async () => { throw new Error("x"); }) as never));
    assert.equal(thrown.allowed, false);
  });
});
