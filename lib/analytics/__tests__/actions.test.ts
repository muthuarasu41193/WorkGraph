import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { AuditEntry, Result } from "../../admin/store.ts";
import { handleAnalyticsExport, handleAssumptionsUpdate, type AnalyticsStore } from "../actions.ts";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "../assumptions.ts";
import { buildAnalytics, type AnalyticsView, type RawData } from "../build.ts";
import { analyticsCsv } from "../export.ts";

const founder = { id: "f0000000-0000-4000-8000-000000000001", role: "founder" as const };
const admin = { id: "a0000000-0000-4000-8000-000000000002", role: "admin" as const };
const support = { id: "50000000-0000-4000-8000-000000000003", role: "support" as const };
const GOOD = { paymentFeePercent: 2.5, paymentFixedFeeInr: 3, usdInrRate: 90 };

type Mode = { read?: Result<Assumptions | null>; audit?: "ok" | "missing" | "error"; write?: "ok" | "missing" | "error" };

function fakeStore(mode: Mode = {}) {
  const audit: AuditEntry[] = [];
  const writes: Assumptions[] = [];
  const store: AnalyticsStore = {
    readAssumptions: async () => mode.read ?? { kind: "ok", value: DEFAULT_ASSUMPTIONS },
    writeAssumptions: async (values) => {
      if (mode.write === "missing") return { kind: "missing" };
      if (mode.write === "error") return { kind: "error" };
      writes.push(values);
      return { kind: "ok", value: null };
    },
    insertAudit: async (entry) => {
      if (mode.audit === "missing") return { kind: "missing" };
      if (mode.audit === "error") return { kind: "error" };
      audit.push(entry);
      return { kind: "ok", value: null };
    },
  };
  return { store, audit, writes };
}

describe("assumptions update", () => {
  it("only the founder may change it; admin and support are refused and nothing is written or audited", async () => {
    for (const actor of [admin, support]) {
      const f = fakeStore();
      const result = await handleAssumptionsUpdate({ store: f.store }, actor, GOOD);
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.status, 403);
      assert.equal(f.writes.length + f.audit.length, 0);
    }
  });

  it("the founder saves valid values and the change is audited with old and new numbers", async () => {
    const f = fakeStore();
    const result = await handleAssumptionsUpdate({ store: f.store }, founder, GOOD);
    assert.equal(result.ok, true);
    assert.deepEqual(f.writes, [GOOD]);
    assert.equal(f.audit[0].action, "analytics.assumptions_update");
    assert.deepEqual(f.audit[0].details, { from: DEFAULT_ASSUMPTIONS, to: GOOD });
  });

  it("rejects bad numbers, unknown keys and non-objects", async () => {
    const bad = [
      { ...GOOD, paymentFeePercent: -1 },
      { ...GOOD, paymentFeePercent: 21 },
      { ...GOOD, paymentFixedFeeInr: 1001 },
      { ...GOOD, usdInrRate: 0 },
      { ...GOOD, usdInrRate: "95" },
      { ...GOOD, extra: 1 },
      { paymentFeePercent: 2 },
      null,
      "x",
    ];
    for (const body of bad) {
      const f = fakeStore();
      const result = await handleAssumptionsUpdate({ store: f.store }, founder, body);
      assert.equal(result.ok, false, JSON.stringify(body));
      if (!result.ok) assert.equal(result.status, 400);
      assert.equal(f.writes.length, 0);
    }
  });

  it("no audit trail means no change", async () => {
    const f = fakeStore({ audit: "error" });
    const result = await handleAssumptionsUpdate({ store: f.store }, founder, GOOD);
    assert.equal(result.ok, false);
    assert.equal(f.writes.length, 0);
  });

  it("a missing settings table answers setup_required and changes nothing", async () => {
    for (const mode of [{ read: { kind: "missing" } }, { audit: "missing" }, { write: "missing" }] as Mode[]) {
      const f = fakeStore(mode);
      const result = await handleAssumptionsUpdate({ store: f.store }, founder, GOOD);
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "setup_required");
      assert.equal(f.writes.length, 0);
    }
  });

  it("a failed write adds a .failed audit entry", async () => {
    const f = fakeStore({ write: "error" });
    const result = await handleAssumptionsUpdate({ store: f.store }, founder, GOOD);
    assert.equal(result.ok, false);
    assert.deepEqual(f.audit.map((e) => e.action), ["analytics.assumptions_update", "analytics.assumptions_update.failed"]);
  });
});

const ID = "99999999-9999-4999-8999-999999999999";
const RAW_EMPTY: RawData = {
  assumptions: { source: "defaults", values: DEFAULT_ASSUMPTIONS, reason: "missing" },
  payments: { kind: "missing" },
  signups: { kind: "missing" },
  passes: { kind: "missing" },
  events: { kind: "missing" },
  usage: { kind: "missing" },
  ai: { kind: "missing" },
  people: { kind: "missing" },
  aiBudget: null,
};
const NOW = new Date("2026-12-15T12:00:00Z");

function richView(): AnalyticsView {
  return buildAnalytics(
    {
      ...RAW_EMPTY,
      payments: { kind: "ok", value: { capped: false, refundColumnsMissing: false, rows: [{ userId: ID, planId: "pass_30", amountPaise: 37900, status: "paid", createdAt: "2026-12-14T10:00:00Z", refundAmountPaise: 0, refundedAt: null }] } },
      ai: { kind: "ok", value: { capped: false, rows: [{ userId: ID, feature: "=HYPERLINK(\"x\")", costUsd: 9, status: "ok", errorCode: null, isEstimate: false, createdAt: "2026-12-14T10:00:00Z" }] } },
      people: { kind: "ok", value: [{ id: ID, email: "secret.person@example.com", tier: "premium", expiresAt: null, complimentary: false, founder: false }] },
    },
    NOW,
  );
}

describe("aggregate export", () => {
  it("support cannot export and nothing is audited", async () => {
    const f = fakeStore();
    const result = await handleAnalyticsExport({ store: f.store, load: async () => richView() }, support);
    assert.equal(result.ok, false);
    assert.equal(f.audit.length, 0);
  });

  it("founder and admin can export, and the export is audited before data is read", async () => {
    for (const actor of [founder, admin]) {
      const f = fakeStore();
      let loadedAfterAudit = false;
      const result = await handleAnalyticsExport({ store: f.store, load: async () => { loadedAfterAudit = f.audit.length === 1; return richView(); } }, actor);
      assert.equal(result.ok, true);
      assert.equal(loadedAfterAudit, true);
      assert.equal(f.audit[0].action, "analytics.export");
    }
  });

  it("no audit trail means no export", async () => {
    const f = fakeStore({ audit: "error" });
    let loaded = false;
    const result = await handleAnalyticsExport({ store: f.store, load: async () => { loaded = true; return richView(); } }, founder);
    assert.equal(result.ok, false);
    assert.equal(loaded, false);
  });

  it("contains aggregates only: no user id, no email, no per-user rows", () => {
    const csv = analyticsCsv(richView());
    assert.doesNotMatch(csv, new RegExp(ID));
    assert.doesNotMatch(csv, /secret\.person|example\.com|@/);
    assert.doesNotMatch(csv, /99999999/);
    assert.match(csv, /^section,label,period,value,unit,note/);
  });

  it("keeps negative numbers as numbers", () => {
    const view = buildAnalytics(
      { ...RAW_EMPTY, payments: { kind: "ok", value: { capped: false, refundColumnsMissing: false, rows: [{ userId: ID, planId: "pass_30", amountPaise: 37900, status: "refunded", createdAt: "2026-11-01T10:00:00Z", refundAmountPaise: 37900, refundedAt: "2026-12-14T10:00:00Z" }] } } },
      NOW,
    );
    assert.match(analyticsCsv(view), /cash by day,net cash,2026-12-14,-379,INR/);
  });

  it("neutralises formula-looking text and marks estimates", () => {
    const csv = analyticsCsv(richView());
    assert.ok(!csv.split("\r\n").some((line) => /(^|,)"?=HYPERLINK/.test(line)), "formula text must be quoted with a leading apostrophe");
    assert.match(csv, /'=HYPERLINK/);
    assert.match(csv, /estimate/);
  });
});
