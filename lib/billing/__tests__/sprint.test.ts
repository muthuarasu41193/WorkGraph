/**
 * Phase 4 "done when": a test payment opens one company only and expires on day 30.
 * The real order and verify handlers run over an in-memory payments table with test keys.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { countdownAccess } from "../../prep-pack/countdown-access";
import type { Entitlement } from "../../subscription/entitlements";
import type { PaymentRecord } from "../grant";
import { handleCreateOrder, handleVerifyPayment, type CreateOrderDeps } from "../handlers";
import { countdownPaywallEnabled } from "../paywall";
import { applyRefund } from "../refund";
import { hmacSha256Hex } from "../signature";
import { activeSprints, grantSprint, sprintPlanId, SPRINT_CHARGE, type SprintGrantDeps } from "../sprint";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const KEY_SECRET = "test_key_secret";
const PAID_AT = new Date("2027-01-01T10:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

const request = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

function shop(options: { selling?: boolean; alreadyOpen?: "pass" | "sprint" | "refused" | null } = {}) {
  const payments: PaymentRecord[] = [];
  const charged: number[] = [];
  const grantDeps: SprintGrantDeps = {
    now: PAID_AT,
    findByOrderId: async (id) => payments.find((row) => row.providerOrderId === id) ?? null,
    findByPaymentId: async (id) => payments.find((row) => row.providerPaymentId === id) ?? null,
    claimCreated: async (rowId, paymentId, grantedUntil) => {
      const row = payments.find((item) => item.id === rowId);
      if (!row || row.status !== "created") return null;
      Object.assign(row, { status: "paid", providerPaymentId: paymentId, grantedUntil });
      return { ...row };
    },
    readSprintExpiry: async (userId, planId) => {
      const ends = payments
        .filter((row) => row.userId === userId && row.planId === planId && row.status === "paid")
        .map((row) => new Date(row.grantedUntil as string).getTime());
      return ends.length ? new Date(Math.max(...ends)) : null;
    },
  };
  const orderDeps: CreateOrderDeps = {
    getSessionUser: async () => ({ id: USER }),
    keyId: () => "rzp_test_key",
    createOrder: async (input) => {
      charged.push(input.amountPaise);
      return { id: `order_${charged.length}`, amount: input.amountPaise, currency: input.currency };
    },
    insertPayment: async (row) => {
      payments.push({ ...row, providerPaymentId: null, status: "created", grantedUntil: null });
    },
    loadVaultListing: async () => null,
    loadVaultPurchase: async () => null,
    ensurePendingVaultPurchase: async () => "unused",
    attachVaultOrderReference: async () => {},
    sprint: {
      selling: async () => options.selling ?? true,
      companyExists: async (slug) => slug === "acme" || slug === "globex",
      alreadyOpen: async () => options.alreadyOpen ?? null,
    },
  };
  const buy = (body: unknown, headers?: Record<string, string>) => handleCreateOrder(request(body, headers), orderDeps);
  const pay = (orderId: string, paymentId: string, options: { user?: string; signature?: string } = {}) =>
    handleVerifyPayment(
      request({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: options.signature ?? hmacSha256Hex(KEY_SECRET, `${orderId}|${paymentId}`),
      }),
      {
        getSessionUser: async () => ({ id: options.user ?? USER }),
        keySecret: () => KEY_SECRET,
        confirmCapture: async () => {},
        grant: (input) => grantSprint(input, grantDeps),
      },
    );
  const open = (now: Date) => activeSprints(payments, now).map((sprint) => sprint.companySlug);
  return { payments, charged, grantDeps, buy, pay, open };
}

const freeUser: Entitlement = { allowed: false, used: 1, limit: 1, resetsAt: null, tier: "free", reason: "limit_reached" };

describe("Company Sprint test payment", () => {
  it("charges the server's ₹299 plus GST, whatever the browser sends", async () => {
    const store = shop();
    const response = await store.buy({ kind: "sprint", companySlug: "acme", amount: 1 });
    assert.equal(response.status, 200);
    assert.deepEqual(store.charged, [35282]);
    assert.equal(SPRINT_CHARGE.totalPaise, 35282);
    assert.equal(store.payments[0].planId, "sprint_30:acme");
    assert.deepEqual(store.open(PAID_AT), [], "an unpaid order opens nothing");
  });

  it("opens that company only, and closes on day 30", async () => {
    const store = shop();
    await store.buy({ kind: "sprint", companySlug: "acme" });
    const paid = await store.pay("order_1", "pay_1");
    assert.equal(paid.status, 200);
    assert.deepEqual(await paid.json(), {
      ok: true,
      kind: "sprint",
      companySlug: "acme",
      grantedUntil: new Date(PAID_AT.getTime() + 30 * DAY).toISOString(),
    });

    const access = (companySlug: string, now: Date) =>
      countdownAccess(
        { userId: USER, key: `${companySlug}|engineer`, companySlug },
        {
          paywallActive: async () => true,
          entitlement: async () => freeUser,
          sprintSlugs: async () => store.open(now),
          claim: async () => "limit",
        },
      );
    const lastMoment = new Date(PAID_AT.getTime() + 30 * DAY - 1);
    assert.deepEqual(await access("acme", lastMoment), { openDays: null, reason: "sprint" });
    assert.deepEqual(await access("globex", lastMoment), { openDays: 1, reason: "used_up" });
    assert.deepEqual(await access("acme", new Date(PAID_AT.getTime() + 30 * DAY)), { openDays: 1, reason: "used_up" });
  });

  it("adds no days when the same payment is verified twice", async () => {
    const store = shop();
    await store.buy({ kind: "sprint", companySlug: "acme" });
    await store.pay("order_1", "pay_1");
    const until = store.payments[0].grantedUntil;
    assert.equal((await store.pay("order_1", "pay_1")).status, 200);
    assert.equal(store.payments[0].grantedUntil, until);
  });

  it("opens nothing for a bad signature or another account", async () => {
    const store = shop();
    await store.buy({ kind: "sprint", companySlug: "acme" });
    assert.equal((await store.pay("order_1", "pay_1", { signature: "0".repeat(64) })).status, 400);
    assert.equal((await store.pay("order_1", "pay_1", { user: OTHER })).status, 403);
    assert.deepEqual(store.open(PAID_AT), []);
  });

  it("refuses a payment row whose amount is not the Sprint price", async () => {
    const store = shop();
    store.payments.push({
      id: "p1",
      userId: USER,
      planId: sprintPlanId("acme"),
      amountPaise: 100,
      currency: "INR",
      providerOrderId: "order_cheap",
      providerPaymentId: null,
      status: "created",
      grantedUntil: null,
    });
    assert.equal((await store.pay("order_cheap", "pay_9")).status, 409);
    assert.deepEqual(store.open(PAID_AT), []);
  });

  it("closes the company at once on a full refund", async () => {
    const store = shop();
    await store.buy({ kind: "sprint", companySlug: "acme" });
    await store.pay("order_1", "pay_1");
    const outcome = await applyRefund(
      { providerPaymentId: "pay_1", providerOrderId: "order_1", amountPaise: 35282, cumulativePaise: 35282 },
      {
        findTarget: async () => ({ ...store.payments[0], refundedAt: null, refundAmountPaise: null }),
        updateRefund: async (update) => {
          store.payments[0].status = update.status;
          return { ...store.payments[0], refundedAt: update.refundedAt, refundAmountPaise: update.refundAmountPaise };
        },
        revertRefund: async () => {},
        listOtherPaid: async () => [],
        readExpiry: async () => assert.fail("a Sprint refund never touches the Pass expiry"),
        lowerExpiry: async () => assert.fail("a Sprint refund never touches the Pass expiry"),
        resolvePlan: async () => ({ kind: "unknown" }),
      },
    );
    assert.deepEqual(outcome, { kind: "full", daysRemoved: false, reason: "not_a_pass" });
    assert.deepEqual(store.open(PAID_AT), []);
  });
});

describe("Company Sprint checkout refuses", () => {
  const cases: [string, Parameters<typeof shop>[0], unknown, Record<string, string>, number][] = [
    ["while the switch is off", { selling: false }, { kind: "sprint", companySlug: "acme" }, {}, 403],
    ["outside India", {}, { kind: "sprint", companySlug: "acme" }, { "x-vercel-ip-country": "US" }, 403],
    ["an unknown company", {}, { kind: "sprint", companySlug: "initech" }, {}, 400],
    ["a Pass holder", { alreadyOpen: "pass" }, { kind: "sprint", companySlug: "acme" }, {}, 409],
    ["a suspended account", { alreadyOpen: "refused" }, { kind: "sprint", companySlug: "acme" }, {}, 403],
    ["a running Sprint", { alreadyOpen: "sprint" }, { kind: "sprint", companySlug: "acme" }, {}, 409],
    ["a Sprint through the Pass path", {}, { kind: "pass", planId: "sprint_30:acme" }, {}, 400],
  ];
  for (const [name, options, body, headers, status] of cases) {
    it(name, async () => {
      const store = shop(options);
      assert.equal((await store.buy(body, headers)).status, status);
      assert.deepEqual(store.charged, []);
    });
  }

  it("has the switch off unless it is exactly true", () => {
    assert.equal(countdownPaywallEnabled({}), false);
    assert.equal(countdownPaywallEnabled({ COUNTDOWN_PAYWALL_ENABLED: "1" }), false);
    assert.equal(countdownPaywallEnabled({ COUNTDOWN_PAYWALL_ENABLED: "true" }), true);
  });
});

describe("Countdown access", () => {
  const deps = {
    paywallActive: async () => true,
    entitlement: async () => ({ ...freeUser, allowed: true, used: 0, reason: "ok" as const }),
    sprintSlugs: async () => [] as string[],
    claim: async () => "claimed" as const,
  };
  const who = { userId: USER, key: "acme|engineer", companySlug: "acme" };

  it("locks nothing while the paywall is off", async () => {
    const off = { ...deps, paywallActive: async () => false, claim: async () => assert.fail("nothing is recorded") };
    assert.deepEqual(await countdownAccess(who, off), { openDays: null, reason: "open" });
  });

  it("gives a free account 3 days of one Countdown, and a visitor 1 day", async () => {
    assert.deepEqual(await countdownAccess(who, deps), { openDays: 3, reason: "free" });
    assert.deepEqual(await countdownAccess({ ...who, userId: null }, deps), { openDays: 1, reason: "sign_in" });
  });

  it("opens everything for a Pass without recording a Countdown", async () => {
    const pass = {
      ...deps,
      entitlement: async () => ({ ...freeUser, allowed: true, limit: -1, tier: "premium" as const, reason: "ok" as const }),
      claim: async () => assert.fail("a Pass leaves no record"),
    };
    assert.deepEqual(await countdownAccess(who, pass), { openDays: null, reason: "pass" });
  });

  it("stays at the preview when a check fails or the account is blocked", async () => {
    const broken = { ...deps, claim: async () => Promise.reject(new Error("down")) };
    assert.deepEqual(await countdownAccess(who, broken), { openDays: 1, reason: "unavailable" });
    const blocked = { ...deps, entitlement: async () => ({ ...freeUser, reason: "blocked" as const }) };
    assert.deepEqual(await countdownAccess(who, blocked), { openDays: 1, reason: "unavailable" });
  });
});
