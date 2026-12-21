import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getAvailableFeatures, getFeatureUsage, getUserEntitlements } from "../index.ts";
import { canUse } from "../../subscription/entitlements.ts";
import type { AccessGrant } from "../types.ts";
import { ERROR, fakeDb, ok } from "./helpers/fake-db.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-15T12:00:00.000Z");
const FREE = { tier: "free" as const, isActive: false };
const PASS = { tier: "premium" as const, isActive: true, expiresAt: new Date("2027-01-30T00:00:00Z") };
const noAdminList = { adminListConfigured: () => false };

function deps(
  db = fakeDb(),
  extra: { subscription?: typeof FREE | typeof PASS | { tier: "free"; isActive: false; readFailed: true }; used?: number; counted?: { n: number } } = {},
) {
  return {
    now: NOW,
    db,
    ...noAdminList,
    readSubscription: async () => extra.subscription ?? FREE,
    countUsage: async () => {
      if (extra.counted) extra.counted.n += 1;
      return extra.used ?? 0;
    },
  };
}

const deny: AccessGrant = { kind: "deny", scopeType: "feature", scopeKey: "cover_letter", expiresAt: null, revokedAt: null };
const allowFeature: AccessGrant = { ...deny, kind: "allow" };

describe("canUse in legacy mode (new tables not migrated)", () => {
  it("behaves exactly as before for a free user", async () => {
    const ok1 = await canUse(USER, "cover_letter", deps(fakeDb(), { used: 2 }));
    assert.deepEqual(ok1, { allowed: true, used: 2, limit: 3, resetsAt: "2027-01-01T00:00:00.000Z", tier: "free", reason: "ok" });
    const full = await canUse(USER, "cover_letter", deps(fakeDb(), { used: 3 }));
    assert.equal(full.reason, "limit_reached");
    assert.equal(full.allowed, false);
  });

  it("behaves exactly as before for a Pass holder, without counting usage", async () => {
    const counted = { n: 0 };
    const result = await canUse(USER, "tailoring", deps(fakeDb(), { subscription: PASS, counted }));
    assert.deepEqual(result, { allowed: true, used: 0, limit: -1, resetsAt: null, tier: "premium", reason: "ok" });
    assert.equal(counted.n, 0);
  });

  it("gives the AI features that had no limit a generous free allowance", async () => {
    for (const [feature, limit] of [["ats_score", 20], ["resume_parse", 20], ["resume_analysis", 20], ["talent_intelligence", 10]] as const) {
      const open = await canUse(USER, feature, deps(fakeDb(), { used: limit - 1 }));
      assert.equal(open.allowed, true, feature);
      assert.equal(open.limit, limit, feature);
      const shut = await canUse(USER, feature, deps(fakeDb(), { used: limit }));
      assert.equal(shut.reason, "limit_reached", feature);
    }
  });

  it("gives ADMIN_EMAILS users unlimited use through the bridge", async () => {
    const db = fakeDb({ identity: ok({ email: "boss@example.test", emailConfirmed: true }) });
    const r = await canUse(USER, "cover_letter", {
      ...deps(db, { used: 99 }),
      isAdminEmail: (e) => e === "boss@example.test",
      adminListConfigured: () => true,
    });
    assert.equal(r.allowed, true);
    assert.equal(r.tier, "founder");
    assert.equal(r.limit, -1);
  });
});

describe("canUse with the new tables", () => {
  const founderDb = (extra = {}) => fakeDb({ role: ok("founder"), suspended: ok(false), enabled: ok(true), grants: ok([]), ...extra });

  it("founder is unlimited and never counted", async () => {
    const counted = { n: 0 };
    const r = await canUse(USER, "cover_letter", deps(founderDb(), { used: 99, counted }));
    assert.deepEqual(r, { allowed: true, used: 0, limit: -1, resetsAt: null, tier: "founder", reason: "ok" });
    assert.equal(counted.n, 0);
  });

  it("founder still works when the profile cannot be read", async () => {
    const r = await canUse(USER, "cover_letter", deps(founderDb(), { subscription: { tier: "free", isActive: false, readFailed: true } }));
    assert.equal(r.allowed, true);
  });

  it("a suspended founder is denied", async () => {
    const r = await canUse(USER, "cover_letter", deps(founderDb({ suspended: ok(true) })));
    assert.equal(r.reason, "suspended");
    assert.equal(r.allowed, false);
  });

  it("a founder is not blocked by a block grant or a disabled feature", async () => {
    const r = await canUse(USER, "cover_letter", deps(founderDb({ grants: ok([deny]), enabled: ok(false) })));
    assert.equal(r.allowed, true);
  });

  it("a disabled feature denies a Pass holder", async () => {
    const db = fakeDb({ role: ok(null), founders: ok(1), enabled: ok(false) });
    const r = await canUse(USER, "cover_letter", deps(db, { subscription: PASS }));
    assert.equal(r.reason, "disabled");
  });

  it("a block denies; a feature grant opens a free user past the cap", async () => {
    const base = { role: ok(null), founders: ok(1) } as const;
    const blocked = await canUse(USER, "cover_letter", deps(fakeDb({ ...base, grants: ok([deny]) }), { subscription: PASS }));
    assert.equal(blocked.reason, "blocked");
    const granted = await canUse(USER, "cover_letter", deps(fakeDb({ ...base, grants: ok([allowFeature]) }), { used: 50 }));
    assert.equal(granted.allowed, true);
    assert.equal(granted.limit, -1);
  });

  it("an expired grant does not help", async () => {
    const expired = { ...allowFeature, expiresAt: new Date("2026-12-01T00:00:00Z") };
    const db = fakeDb({ role: ok(null), founders: ok(1), grants: ok([expired]) });
    assert.equal((await canUse(USER, "cover_letter", deps(db, { used: 3 }))).reason, "limit_reached");
  });

  it("any real read failure denies everyone, including paid users", async () => {
    for (const broken of [{ role: ERROR }, { suspended: ERROR }, { enabled: ERROR }, { grants: ERROR }]) {
      const r = await canUse(USER, "cover_letter", deps(fakeDb(broken), { subscription: PASS }));
      assert.equal(r.allowed, false, JSON.stringify(broken));
      assert.equal(r.reason, "unavailable");
    }
  });

  it("an unknown feature is denied", async () => {
    const r = await canUse(USER, "made_up" as never, deps(founderDb()));
    assert.equal(r.reason, "unavailable");
  });
});

describe("helper functions over canUse", () => {
  it("report usage, entitlements and available features", async () => {
    const d = deps(fakeDb(), { used: 3 });
    assert.deepEqual(await getFeatureUsage(USER, "cover_letter", d), { allowed: false, used: 3, limit: 3, remaining: 0 });
    const all = await getUserEntitlements(USER, d);
    assert.equal(all.cover_letter.reason, "limit_reached");
    assert.deepEqual(await getAvailableFeatures(USER, deps(fakeDb(), { subscription: PASS })), [
      "cover_letter", "tailoring", "talent_intelligence", "ats_score", "resume_report", "resume_parse", "resume_analysis", "question_unlock", "countdown", "practice_feedback",
    ]);
  });
});
