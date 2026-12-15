import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  activationFunnel,
  activeUsers,
  aiCostByUser,
  aiSummary,
  cashByDay,
  cashByMonth,
  cashTotals,
  emailPrefix,
  featureAdoption,
  marginPerPass,
  overspenders,
  repeatPurchase,
  shortId,
  type AiRow,
  type PaymentRow,
} from "../compute.ts";
import { DEFAULT_ASSUMPTIONS } from "../assumptions.ts";

const NOW = new Date("2026-12-15T12:00:00Z");
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

function pay(over: Partial<PaymentRow>): PaymentRow {
  return { userId: U1, planId: "pass_30", amountPaise: 37900, status: "paid", createdAt: "2026-12-14T10:00:00Z", refundAmountPaise: 0, refundedAt: null, ...over };
}
function ai(over: Partial<AiRow>): AiRow {
  return { userId: U1, feature: "cover_letter", costUsd: 0.01, status: "ok", errorCode: null, isEstimate: false, createdAt: "2026-12-14T10:00:00Z", ...over };
}

describe("cash and refunds", () => {
  it("counts paid and refunded payments, never created or failed", () => {
    const rows = [pay({}), pay({ status: "failed" }), pay({ status: "created" }), pay({ status: "refunded", refundedAt: "2026-12-15T01:00:00Z" })];
    const day = cashByDay(rows, NOW, 3);
    assert.equal(day.length, 3);
    const d14 = day.find((d) => d.period === "2026-12-14")!;
    assert.equal(d14.grossPaise, 75800);
    assert.equal(d14.count, 2);
    const d15 = day.find((d) => d.period === "2026-12-15")!;
    assert.equal(d15.refundPaise, 37900);
    assert.equal(d15.netPaise, -37900);
  });

  it("a partial refund keeps the payment paid and removes only that amount from net", () => {
    const rows = [pay({ refundAmountPaise: 10000, refundedAt: "2026-12-15T02:00:00Z" })];
    const totals = cashTotals(rows, new Date("2026-12-01T00:00:00Z"));
    assert.equal(totals.grossPaise, 37900);
    assert.equal(totals.refundPaise, 10000);
    assert.equal(totals.netPaise, 27900);
  });

  it("zero-fills 12 months and puts payments in the right month", () => {
    const months = cashByMonth([pay({ createdAt: "2026-10-03T00:00:00Z" })], NOW, 12);
    assert.equal(months.length, 12);
    assert.equal(months[0].period, "2026-01");
    assert.equal(months[11].period, "2026-12");
    assert.equal(months.find((m) => m.period === "2026-10")!.grossPaise, 37900);
    assert.equal(months.find((m) => m.period === "2026-11")!.grossPaise, 0);
  });

  it("splits Pass cash from Vault cash", () => {
    const totals = cashTotals([pay({}), pay({ planId: "vault:abc", amountPaise: 9900 })], new Date("2026-12-01T00:00:00Z"));
    assert.equal(totals.passGrossPaise, 37900);
    assert.equal(totals.vaultGrossPaise, 9900);
  });

  it("repeat purchase rate ignores Vault payments and anonymous rows", () => {
    const rows = [pay({}), pay({}), pay({ userId: U2 }), pay({ planId: "vault:x", userId: U2 }), pay({ userId: null })];
    assert.deepEqual(repeatPurchase(rows), { buyers: 2, repeaters: 1, rate: 50 });
    assert.equal(repeatPurchase([]).rate, null);
  });
});

describe("activity", () => {
  it("active users are distinct across sources and windows", () => {
    const events = [{ userId: U1, createdAt: "2026-12-15T08:00:00Z" }, { userId: U2, createdAt: "2026-12-01T08:00:00Z" }];
    const usage = [{ userId: U1, createdAt: "2026-12-14T08:00:00Z" }, { userId: null, createdAt: "2026-12-15T08:00:00Z" }];
    assert.deepEqual(activeUsers([events, usage], NOW), { d1: 1, d7: 1, d30: 2 });
  });

  it("funnel counts distinct users per step and the share of signups", () => {
    const events = [
      { userId: U1, event: "signup", createdAt: "2026-12-10T00:00:00Z" },
      { userId: U2, event: "signup", createdAt: "2026-12-10T00:00:00Z" },
      { userId: U1, event: "resume_uploaded", createdAt: "2026-12-10T00:00:00Z" },
      { userId: U1, event: "resume_uploaded", createdAt: "2026-12-11T00:00:00Z" },
    ];
    const steps = activationFunnel(events, new Date("2026-11-15T00:00:00Z"));
    assert.equal(steps[0].users, 2);
    assert.equal(steps[1].users, 1);
    assert.equal(steps[1].percentOfFirst, 50);
    assert.equal(steps[5].percentOfFirst, 0);
  });

  it("feature adoption reports uses per person and share of active users", () => {
    const rows = [
      { userId: U1, feature: "tailoring", createdAt: "2026-12-14T00:00:00Z" },
      { userId: U1, feature: "tailoring", createdAt: "2026-12-14T01:00:00Z" },
      { userId: U2, feature: "tailoring", createdAt: "2026-12-14T02:00:00Z" },
    ];
    const [row] = featureAdoption(rows, new Date("2026-11-15T00:00:00Z"), 4);
    assert.deepEqual({ users: row.users, uses: row.uses, usesPerUser: row.usesPerUser, percentOfActive: row.percentOfActive }, { users: 2, uses: 3, usesPerUser: 1.5, percentOfActive: 50 });
  });
});

describe("AI cost, margin and overspend", () => {
  const since = new Date("2026-09-16T00:00:00Z");

  it("sums cost by feature and lists failures by code", () => {
    const rows = [ai({}), ai({ costUsd: 0.04 }), ai({ status: "error", errorCode: "timeout", costUsd: 0 }), ai({ isEstimate: true, feature: "tailoring" })];
    const summary = aiSummary(rows, since);
    assert.equal(summary.calls, 4);
    assert.equal(summary.failed, 1);
    assert.equal(summary.failureRate, 25);
    assert.equal(summary.estimatedCalls, 1);
    assert.equal(summary.byFeature[0].feature, "cover_letter");
    assert.deepEqual(summary.failures, [{ errorCode: "timeout", count: 1 }]);
  });

  it("margin is price minus the assumed fee minus the average AI cost of buyers", () => {
    const rows = [pay({ amountPaise: 950000 }), pay({ userId: U2, amountPaise: 950000 })];
    const aiByUser = new Map([[U1, 1], [U2, 3]]);
    const [m] = marginPerPass(rows, aiByUser, { paymentFeePercent: 2, paymentFixedFeeInr: 0, usdInrRate: 95 }, since);
    assert.equal(m.buyers, 2);
    assert.equal(m.avgPriceUsd, 100);
    assert.equal(m.feeUsd, 2);
    assert.equal(m.avgAiCostUsd, 2);
    assert.equal(m.marginUsd, 96);
    assert.equal(m.marginPercent, 96);
  });

  it("margin leaves out refunded payments, Vault payments and a zero-buyer plan", () => {
    const rows = [pay({ status: "refunded" }), pay({ planId: "vault:x" })];
    assert.deepEqual(marginPerPass(rows, new Map(), DEFAULT_ASSUMPTIONS, since), []);
  });

  it("overspenders are payers whose AI cost is above what they paid, net of refunds", () => {
    const users = aiCostByUser([ai({ costUsd: 5 }), ai({ userId: U2, costUsd: 5 }), ai({ userId: "33333333-3333-4333-8333-333333333333", costUsd: 50 })], since);
    // U1 paid about $4 (379 INR at 95), U2 paid 950 INR = $10, the third user never paid.
    const payments = [pay({ amountPaise: 38000 }), pay({ userId: U2, amountPaise: 95000 })];
    const list = overspenders(users, payments, 95, new Date("2026-09-16T00:00:00Z"));
    assert.deepEqual(list.map((o) => o.userId), [U1]);
    assert.equal(list[0].paidUsd, 4);
    assert.equal(list[0].excessUsd, 1);
  });
});

describe("staff labels", () => {
  it("shows a short id and only the email prefix, never the domain", () => {
    assert.equal(shortId(U1), "11111111");
    assert.equal(emailPrefix("founder.name@example.com"), "founder.name");
    assert.equal(emailPrefix(null), null);
    assert.equal(emailPrefix("@x.com"), null);
  });
});
