import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEFAULT_ASSUMPTIONS } from "../assumptions.ts";
import type { PaymentRow } from "../compute.ts";
import { countPasses, istDay, moneyBreakdown, periodRow } from "../daily.ts";

// 30 Dec 2026, 02:00 in India (29 Dec 20:30 UTC).
const NOW = new Date("2026-12-29T20:30:00Z");

const pay = (over: Partial<PaymentRow>): PaymentRow => ({
  userId: "u1", planId: "pass_30", amountPaise: 58882, status: "paid",
  createdAt: "2026-12-29T19:00:00Z", refundAmountPaise: 0, refundedAt: null, ...over,
});

describe("India days", () => {
  it("rolls the day over at midnight in India, not UTC", () => {
    assert.equal(istDay(NOW), "2026-12-30");
    assert.equal(istDay("2026-12-29T18:29:00Z"), "2026-12-29");
    assert.equal(istDay("2026-12-29T18:30:00Z"), "2026-12-30");
  });
});

describe("periodRow", () => {
  it("adds the chosen days and the same number of days before them", () => {
    const byDay = new Map([["2026-12-30", 2], ["2026-12-29", 3], ["2026-12-28", 4], ["2026-11-01", 99]]);
    assert.deepEqual(periodRow(byDay, { days: ["2026-12-29", "2026-12-30"], prevDays: ["2026-12-27", "2026-12-28"] }), { current: 5, previous: 4 });
  });
});

describe("moneyBreakdown", () => {
  it("takes GST, fees, AI cost and the seller's share out of what was collected", () => {
    const rows = [pay({}), pay({ userId: "u2", planId: "vault:x", amountPaise: 11800 })];
    const m = moneyBreakdown(rows, 1, DEFAULT_ASSUMPTIONS, 0.3, NOW);
    assert.equal(m.collectedPaise, 70682);
    assert.equal(m.gstPaise, 10782);
    assert.equal(m.feePaise, Math.round(70682 * 0.0236));
    assert.equal(m.aiPaise, 9500);
    assert.equal(m.sellerPaise, 7000);
    assert.equal(m.keptPaise, 70682 - 10782 - m.feePaise - 9500 - 7000);
    assert.equal(m.runRatePaise, 49900);
  });

  it("counts a refund against the total and its GST", () => {
    const m = moneyBreakdown([pay({ status: "refunded" })], 0, DEFAULT_ASSUMPTIONS, 0.3, NOW);
    assert.equal(m.refundPaise, 58882);
    assert.equal(m.gstPaise, 0);
    assert.equal(m.runRatePaise, 0);
  });
});

describe("moneyBreakdown, older and part-refunded sales", () => {
  it("takes no GST from orders placed before GST was added", () => {
    const m = moneyBreakdown([pay({ planId: "vault:x", amountPaise: 49900, createdAt: "2026-12-10T10:00:00Z" })], 0, DEFAULT_ASSUMPTIONS, 0.25, NOW);
    assert.equal(m.gstPaise, 0);
    assert.equal(m.sellerPaise, 37425);
  });

  it("pays the seller nothing on a part-refunded sale, and counts a late refund of an old sale", () => {
    const part = moneyBreakdown([pay({ planId: "vault:x", amountPaise: 11800, refundAmountPaise: 100 })], 0, DEFAULT_ASSUMPTIONS, 0.25, NOW);
    assert.equal(part.sellerPaise, 0);
    const late = moneyBreakdown([pay({ createdAt: "2026-11-01T10:00:00Z", status: "refunded", refundedAt: "2026-12-28T10:00:00Z" })], 0, DEFAULT_ASSUMPTIONS, 0.25, NOW);
    assert.equal(late.collectedPaise, 0);
    assert.equal(late.refundPaise, 58882);
  });
});

describe("countPasses", () => {
  it("counts only bought Passes as paid; staff are left out; hand-set ones are separate", () => {
    assert.deepEqual(countPasses(["buyer", "byhand", "boss"], new Set(["buyer", "boss"]), new Set(["boss"])), { paid: 1, manual: 1 });
  });
});
