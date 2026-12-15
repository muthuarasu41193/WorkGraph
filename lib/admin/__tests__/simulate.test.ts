import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decideAccess } from "../../access/decide.ts";
import { loadAccessInputs } from "../../access/load.ts";
import { fakeDb, ok } from "../../access/__tests__/helpers/fake-db.ts";
import { simulateAccess } from "../simulate.ts";

const USER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const NOW = new Date("2026-12-15T00:00:00Z");
const free = async () => ({ tier: "free" as const, isActive: false });

describe("permission simulator", () => {
  it("returns exactly what decideAccess decides for the same inputs, with the trace", async () => {
    const deps = { db: fakeDb({ role: ok(null), founders: ok(1), suspended: ok(false), enabled: ok(true), grants: ok([]) }), now: NOW, readSubscription: free, countUsage: async () => 1 };
    const sim = await simulateAccess(USER, "cover_letter", deps);
    const direct = decideAccess(await loadAccessInputs(USER, "cover_letter", deps));
    assert.deepEqual(sim.decision, direct);
    assert.ok(sim.decision.trace.length > 3);
    assert.equal(sim.decision.allowed, true);
    assert.equal(sim.remaining, 2);
  });

  it("shows a suspended founder as denied (suspension comes first) and a block over a grant", async () => {
    const suspended = await simulateAccess(USER, "ats_score", {
      db: fakeDb({ role: ok("founder"), suspended: ok(true), enabled: ok(true), grants: ok([]) }), now: NOW, readSubscription: free, countUsage: async () => 0,
    });
    assert.equal(suspended.decision.reason, "suspended");
    assert.equal(suspended.staffRole, "founder");

    const blocked = await simulateAccess(USER, "ats_score", {
      db: fakeDb({
        role: ok(null), founders: ok(1), suspended: ok(false), enabled: ok(true),
        grants: ok([
          { kind: "allow", scopeType: "feature", scopeKey: "ats_score", expiresAt: null, revokedAt: null },
          { kind: "deny", scopeType: "feature", scopeKey: "ats_score", expiresAt: null, revokedAt: null },
        ]),
      }), now: NOW, readSubscription: free, countUsage: async () => 0,
    });
    assert.equal(blocked.decision.reason, "blocked");
  });

  it("founder is unlimited and an unknown feature is denied", async () => {
    const base = { db: fakeDb({ role: ok("founder"), suspended: ok(false), enabled: ok(true), grants: ok([]) }), now: NOW, readSubscription: free, countUsage: async () => 0 };
    assert.equal((await simulateAccess(USER, "cover_letter", base)).remaining, null);
    assert.equal((await simulateAccess(USER, "made_up", base)).decision.allowed, false);
  });

  it("captures the plan the product would see", async () => {
    const sim = await simulateAccess(USER, "cover_letter", {
      db: fakeDb({ role: ok(null), founders: ok(1), suspended: ok(false), enabled: ok(true), grants: ok([]) }), now: NOW,
      readSubscription: async () => ({ tier: "premium" as const, isActive: true, expiresAt: new Date("2027-01-01T00:00:00Z") }), countUsage: async () => 0,
    });
    assert.equal(sim.subscription?.tier, "premium");
    assert.equal(sim.decision.allowed, true);
  });
});
