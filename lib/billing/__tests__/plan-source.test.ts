import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fallbackCatalog } from "../../plans/fallback.ts";
import type { Catalog } from "../../plans/types.ts";
import { grantPass, type GrantDeps, type PaymentRecord } from "../grant.ts";
import { handleCreateOrder } from "../handlers.ts";
import { listBuyablePasses, resolvePassPlan, toPassPlan } from "../plan-source.ts";
import { PASS_PLANS } from "../plans.ts";
import { usdToPaise } from "../usd.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-15T10:00:00.000Z");

function catalog(edit: (c: Catalog) => Catalog = (c) => c): Catalog {
  return edit({ ...fallbackCatalog(), source: "database" });
}
const reader = (value: Catalog) => async () => ({ kind: "ok" as const, value });
const withPlan = (key: string, patch: Record<string, unknown>) => (c: Catalog): Catalog => ({
  ...c,
  plans: c.plans.map((p) => (p.key === key ? { ...p, ...patch } : p)),
});

function orderRequest(body: unknown): Request {
  return new Request("http://localhost/api/billing/razorpay/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function orderDeps(read: () => Promise<{ kind: "ok"; value: Catalog } | { kind: "error" }>, seen: { amount?: number; row?: { planId: string; amountPaise: number } }) {
  return {
    getSessionUser: async () => ({ id: USER }),
    keyId: () => "rzp_test_public",
    newId: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    resolvePlan: (planId: string) => resolvePassPlan(planId, "order", read as never),
    createOrder: async (input: { amountPaise: number; currency: "INR" }) => {
      seen.amount = input.amountPaise;
      return { id: "order_1", amount: input.amountPaise, currency: input.currency };
    },
    insertPayment: async (row: { planId: string; amountPaise: number }) => {
      seen.row = row;
    },
    loadVaultListing: async () => { throw new Error("no vault"); },
    loadVaultPurchase: async () => { throw new Error("no vault"); },
    ensurePendingVaultPurchase: async () => { throw new Error("no vault"); },
    attachVaultOrderReference: async () => { throw new Error("no vault"); },
  };
}

describe("checkout takes the price from the plan table", () => {
  it("charges the rupee amount converted from the USD price in the plan row, ignoring the browser", async () => {
    const seen: { amount?: number; row?: { planId: string; amountPaise: number } } = {};
    const read = reader(catalog(withPlan("pass_30", { priceUsdCents: 599 })));
    const response = await handleCreateOrder(orderRequest({ planId: "pass_30", amount: 1, priceUsdCents: 1 }), orderDeps(read, seen));
    assert.equal(response.status, 200);
    assert.equal(seen.amount, usdToPaise(5.99));
    assert.notEqual(seen.amount, PASS_PLANS.pass_30.amountPaise);
    assert.equal(seen.row?.amountPaise, usdToPaise(5.99));
    const body = (await response.json()) as { amount: number };
    assert.equal(body.amount, usdToPaise(5.99));
  });

  it("sells a Pass an admin created, and refuses one that is switched off, hidden from sale or not a Pass", async () => {
    const seen: { amount?: number } = {};
    const created = catalog((c) => ({
      ...c,
      plans: [...c.plans, { key: "pass_14", name: "Pass 14", description: "", tier: "premium", priceUsdCents: 299, durationDays: 14, visible: true, active: true, sort: 5, previousAmountsPaise: [] }],
    }));
    const ok = await handleCreateOrder(orderRequest({ planId: "pass_14" }), orderDeps(reader(created), seen));
    assert.equal(ok.status, 200);
    assert.equal(seen.amount, usdToPaise(2.99));

    for (const planId of ["pass_90", "pro", "free", "lifetime"]) {
      const touched: { amount?: number } = {};
      const read = reader(catalog(withPlan("pass_90", { active: false })));
      const response = await handleCreateOrder(orderRequest({ planId }), orderDeps(read, touched));
      assert.equal(response.status, 400, planId);
      assert.equal(touched.amount, undefined, planId);
    }
  });

  it("refuses with 503 and creates no order when the plan table cannot be read", async () => {
    const seen: { amount?: number } = {};
    const response = await handleCreateOrder(orderRequest({ planId: "pass_30" }), orderDeps((async () => ({ kind: "error" })) as never, seen));
    assert.equal(response.status, 503);
    assert.equal(seen.amount, undefined);
  });

  it("with no plan table, charges exactly the built-in amounts", async () => {
    const seen: { amount?: number } = {};
    const constants = async () => ({ kind: "ok" as const, value: fallbackCatalog() });
    const response = await handleCreateOrder(orderRequest({ planId: "pass_90" }), orderDeps(constants, seen));
    assert.equal(response.status, 200);
    assert.equal(seen.amount, PASS_PLANS.pass_90.amountPaise);
  });
});

function payment(amountPaise: number, planId = "pass_30"): PaymentRecord {
  return { id: "row_1", userId: USER, planId, amountPaise, currency: "INR", providerOrderId: "order_1", providerPaymentId: null, status: "created", grantedUntil: null };
}

function grantDeps(row: PaymentRecord, read: () => Promise<{ kind: "ok"; value: Catalog } | { kind: "error" }>): GrantDeps & { writes: string[] } {
  const writes: string[] = [];
  return {
    now: NOW,
    writes,
    findByOrderId: async () => row,
    findByPaymentId: async () => null,
    claimCreated: async (_id, paymentId, until) => ({ ...row, status: "paid", providerPaymentId: paymentId, grantedUntil: until }),
    readExpiry: async () => null,
    writePremium: async (_user, expiresAt) => { writes.push(expiresAt); },
    resolvePlan: (planId) => resolvePassPlan(planId, "grant", read as never),
  };
}

describe("verifying a payment after a plan edit", () => {
  it("still grants an order created at the old price after the price changed, for the current length", async () => {
    const oldAmount = PASS_PLANS.pass_30.amountPaise;
    const edited = catalog(withPlan("pass_30", { priceUsdCents: 599, previousAmountsPaise: [29900, oldAmount] }));
    const deps = grantDeps(payment(oldAmount), reader(edited));
    const result = await grantPass({ providerOrderId: "order_1", providerPaymentId: "pay_1" }, deps);
    assert.equal(result.applied, true);
    assert.equal(deps.writes.length, 1);
  });

  it("still accepts the original legacy amount and the built-in amount even if the row has no history", async () => {
    const edited = catalog(withPlan("pass_30", { priceUsdCents: 599, previousAmountsPaise: [] }));
    for (const amount of [29900, PASS_PLANS.pass_30.amountPaise]) {
      const result = await grantPass({ providerOrderId: "order_1", providerPaymentId: "pay_1" }, grantDeps(payment(amount), reader(edited)));
      assert.equal(result.applied, true, String(amount));
    }
  });

  it("refuses an amount that was never charged for this plan", async () => {
    const deps = grantDeps(payment(100), reader(catalog()));
    await assert.rejects(() => grantPass({ providerOrderId: "order_1", providerPaymentId: "pay_1" }, deps), /does not match the plan/);
    assert.equal(deps.writes.length, 0);
  });

  it("still grants after the plan was switched off, because the buyer already paid", async () => {
    const off = catalog(withPlan("pass_30", { active: false, visible: false }));
    const result = await grantPass({ providerOrderId: "order_1", providerPaymentId: "pay_1" }, grantDeps(payment(PASS_PLANS.pass_30.amountPaise), reader(off)));
    assert.equal(result.applied, true);
  });

  it("fails with 503, granting nothing, when the plan table cannot be read", async () => {
    const deps = grantDeps(payment(PASS_PLANS.pass_30.amountPaise), (async () => ({ kind: "error" })) as never);
    await assert.rejects(() => grantPass({ providerOrderId: "order_1", providerPaymentId: "pay_1" }, deps), (error: unknown) => (error as { status?: number }).status === 503);
    assert.equal(deps.writes.length, 0);
  });

  it("an edited length changes the days of the next grant but only ever adds to the paid period", async () => {
    const deps = grantDeps(payment(PASS_PLANS.pass_30.amountPaise), reader(catalog(withPlan("pass_30", { durationDays: 10 }))));
    const result = await grantPass({ providerOrderId: "order_1", providerPaymentId: "pay_1" }, deps);
    assert.equal(result.grantedUntil, new Date(NOW.getTime() + 10 * 86_400_000).toISOString());
  });
});

describe("plan lookups", () => {
  it("toPassPlan keeps earlier amounts and drops the current one from the legacy list", () => {
    const plan = toPassPlan({ ...fallbackCatalog().plans[1], priceUsdCents: 399 });
    assert.ok(plan);
    assert.equal(plan.amountPaise, PASS_PLANS.pass_30.amountPaise);
    assert.deepEqual(plan.legacyAmountsPaise, [29900]);
  });

  it("lists buyable passes shortest first and skips hidden, off and non-Pass plans", () => {
    const c = catalog(withPlan("pass_90", { visible: false }));
    assert.deepEqual(listBuyablePasses(c).map((p) => p.id), ["pass_30"]);
  });

  it("no source file takes a price or plan from the request body", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("lib/billing/handlers.ts", "utf8");
    assert.doesNotMatch(source, /body\.(amount|price)/i);
  });
});
