import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decideAccess } from "../decide.ts";
import type { AccessGrant, AccessInputs } from "../types.ts";

const NOW = new Date("2026-12-15T12:00:00.000Z");
const PAST = new Date("2026-12-01T00:00:00.000Z");
const FUTURE = new Date("2027-01-01T00:00:00.000Z");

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
    subscription: { tier: "free", isActive: false, readFailed: false },
    freeLimit: 3,
    used: 0,
    ...overrides,
  };
}

function grant(overrides: Partial<AccessGrant> = {}): AccessGrant {
  return {
    kind: "allow",
    scopeType: "feature",
    scopeKey: "cover_letter",
    expiresAt: null,
    revokedAt: null,
    ...overrides,
  };
}

const PAID = { tier: "premium" as const, isActive: true, readFailed: false };
const EXPIRED_PASS = { tier: "premium" as const, isActive: false, readFailed: false };

describe("decideAccess order", () => {
  it("1. suspended beats everything, including the founder", () => {
    const d = decideAccess(inputs({ suspended: true, isFounder: true, subscription: PAID, grants: [grant()] }));
    assert.equal(d.allowed, false);
    assert.equal(d.reason, "suspended");
  });

  it("2. founder is allowed with no limit, even over the free cap, with a block, or with the feature off", () => {
    const d = decideAccess(
      inputs({
        isFounder: true,
        featureEnabled: false,
        used: 99,
        grants: [grant({ kind: "deny" })],
      }),
    );
    assert.equal(d.allowed, true);
    assert.equal(d.tier, "founder");
    assert.equal(d.limit, -1);
    assert.equal(d.needsUsage, false);
  });

  it("3. a feature that is switched off denies a paying user", () => {
    const d = decideAccess(inputs({ featureEnabled: false, subscription: PAID }));
    assert.equal(d.reason, "disabled");
    assert.equal(d.allowed, false);
  });

  it("4. an explicit block beats a grant and a paid plan", () => {
    const d = decideAccess(inputs({ subscription: PAID, grants: [grant(), grant({ kind: "deny" })] }));
    assert.equal(d.reason, "blocked");
  });

  it("4. a wildcard block covers every feature", () => {
    const d = decideAccess(inputs({ grants: [grant({ kind: "deny", scopeKey: "*" })] }));
    assert.equal(d.reason, "blocked");
  });

  it("4. a block on another feature does not apply", () => {
    const d = decideAccess(inputs({ grants: [grant({ kind: "deny", scopeKey: "tailoring" })] }));
    assert.equal(d.allowed, true);
  });

  it("5. a feature grant allows past the free limit, without a paid plan", () => {
    const d = decideAccess(inputs({ used: 50, grants: [grant()] }));
    assert.equal(d.allowed, true);
    assert.equal(d.limit, -1);
    assert.equal(d.needsUsage, false);
  });

  it("5. a plan grant acts like an active paid plan", () => {
    const d = decideAccess(inputs({ used: 50, grants: [grant({ scopeType: "plan", scopeKey: "premium" })] }));
    assert.equal(d.allowed, true);
    assert.equal(d.tier, "premium");
  });

  it("5. an unknown plan grant key is ignored", () => {
    const d = decideAccess(inputs({ used: 50, grants: [grant({ scopeType: "plan", scopeKey: "gold" })] }));
    assert.equal(d.reason, "limit_reached");
  });

  it("5. expired and revoked grants are ignored; expired and revoked blocks too", () => {
    assert.equal(decideAccess(inputs({ used: 3, grants: [grant({ expiresAt: PAST })] })).reason, "limit_reached");
    assert.equal(decideAccess(inputs({ used: 3, grants: [grant({ revokedAt: PAST })] })).reason, "limit_reached");
    assert.equal(decideAccess(inputs({ grants: [grant({ kind: "deny", expiresAt: PAST })] })).allowed, true);
    assert.equal(decideAccess(inputs({ grants: [grant({ kind: "deny", revokedAt: PAST })] })).allowed, true);
  });

  it("5. a grant with a future expiry is active", () => {
    assert.equal(decideAccess(inputs({ used: 9, grants: [grant({ expiresAt: FUTURE })] })).allowed, true);
  });

  it("5. a grant still works when the Pass has expired", () => {
    const d = decideAccess(inputs({ used: 9, subscription: EXPIRED_PASS, grants: [grant()] }));
    assert.equal(d.allowed, true);
  });

  it("6. an active paid plan is unlimited and never needs a usage count", () => {
    const d = decideAccess(inputs({ subscription: PAID, used: null }));
    assert.equal(d.allowed, true);
    assert.equal(d.limit, -1);
    assert.equal(d.tier, "premium");
    assert.equal(d.needsUsage, false);
  });

  it("6. an expired Pass falls back to the free limit", () => {
    const d = decideAccess(inputs({ subscription: EXPIRED_PASS, used: 3 }));
    assert.equal(d.reason, "limit_reached");
    assert.equal(d.tier, "free");
  });

  it("6. an unreadable plan denies instead of opening the free quota", () => {
    const d = decideAccess(inputs({ subscription: { tier: "free", isActive: false, readFailed: true } }));
    assert.equal(d.reason, "unavailable");
  });

  it("7. free limit boundaries", () => {
    assert.equal(decideAccess(inputs({ used: 2 })).allowed, true);
    const atLimit = decideAccess(inputs({ used: 3 }));
    assert.equal(atLimit.allowed, false);
    assert.equal(atLimit.reason, "limit_reached");
    assert.equal(atLimit.used, 3);
    assert.equal(atLimit.limit, 3);
  });

  it("7. asks for a usage count when it reaches the free limit without one", () => {
    const d = decideAccess(inputs({ used: null }));
    assert.equal(d.needsUsage, true);
    assert.equal(d.allowed, false);
  });

  it("7. a feature with no free allowance is limit_reached with limit 0", () => {
    const d = decideAccess(inputs({ freeLimit: 0, used: null }));
    assert.equal(d.reason, "limit_reached");
    assert.equal(d.limit, 0);
    assert.equal(d.needsUsage, false);
  });

  it("7. a nonsense usage count denies", () => {
    assert.equal(decideAccess(inputs({ used: -1 })).reason, "unavailable");
    assert.equal(decideAccess(inputs({ used: Number.NaN })).reason, "unavailable");
  });

  it("8. an unknown feature is denied, even for the founder", () => {
    const d = decideAccess(inputs({ knownFeature: false, feature: "made_up", isFounder: true }));
    assert.equal(d.allowed, false);
    assert.equal(d.reason, "unavailable");
  });

  it("8. unreadable access data denies everyone, including the founder", () => {
    const d = decideAccess(inputs({ accessReadable: false, isFounder: true, subscription: PAID }));
    assert.equal(d.allowed, false);
    assert.equal(d.reason, "unavailable");
  });
});

describe("decideAccess trace", () => {
  it("lists each rule checked, in order, ending at the deciding rule", () => {
    const d = decideAccess(inputs({ used: 3 }));
    assert.deepEqual(
      d.trace.map((s) => s.rule),
      ["known_feature", "access_data", "suspended", "founder", "feature_enabled", "block", "grant", "paid_plan", "free_limit"],
    );
    assert.equal(d.trace.at(-1)?.outcome, "deny");
  });

  it("stops at the first deciding rule", () => {
    const d = decideAccess(inputs({ suspended: true }));
    assert.equal(d.trace.at(-1)?.rule, "suspended");
  });
});
