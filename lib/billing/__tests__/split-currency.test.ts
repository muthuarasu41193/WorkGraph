import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fallbackCatalog } from "../../plans/fallback.ts";
import type { Catalog } from "../../plans/types.ts";
import { currencyForCountry, currencyFromHeaders } from "../currency.ts";
import { grantPass, type GrantDeps, type PaymentRecord } from "../grant.ts";
import { handleCreateOrder } from "../handlers.ts";
import { resolvePassPlan } from "../plan-source.ts";
import { chargeAmount, isAcceptedPassAmount, PASS_PLANS, passPriceNote } from "../plans.ts";
import { rupeesToChargeCents, usdToPaise } from "../usd.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const SELLER = "22222222-2222-4222-8222-222222222222";
const EXPERIENCE = "33333333-3333-4333-8333-333333333333";

function orderRequest(body: unknown, country?: string): Request {
  return new Request("http://localhost/api/billing/razorpay/order", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(country ? { "x-vercel-ip-country": country } : {}) },
    body: JSON.stringify(body),
  });
}

type Seen = { amount?: number; currency?: string; rowAmount?: number; rowCurrency?: string; purchaseInr?: number };

function orderDeps(seen: Seen) {
  return {
    getSessionUser: async () => ({ id: USER }),
    keyId: () => "rzp_test_public",
    newId: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    createOrder: async (input: { amountPaise: number; currency: "INR" | "USD" }) => {
      seen.amount = input.amountPaise;
      seen.currency = input.currency;
      return { id: "order_1", amount: input.amountPaise, currency: input.currency };
    },
    insertPayment: async (row: { amountPaise: number; currency: string }) => {
      seen.rowAmount = row.amountPaise;
      seen.rowCurrency = row.currency;
    },
    loadVaultListing: async () => ({ id: EXPERIENCE, sellerId: SELLER, status: "published", priceInr: 499 }),
    loadVaultPurchase: async () => null,
    ensurePendingVaultPurchase: async (input: { amountInr: number }) => {
      seen.purchaseInr = input.amountInr;
      return "purchase_1";
    },
    attachVaultOrderReference: async () => {},
  };
}

describe("which currency a buyer is charged in", () => {
  it("is rupees in India and dollars in other countries", () => {
    assert.equal(currencyForCountry("IN"), "INR");
    assert.equal(currencyForCountry(" in "), "INR");
    assert.equal(currencyForCountry("US"), "USD");
    assert.equal(currencyForCountry("GB"), "USD");
  });

  it("stays rupees when the country is unknown, so every payment method still works", () => {
    for (const value of [undefined, null, "", "XX", "India"]) {
      assert.equal(currencyForCountry(value), "INR", String(value));
    }
  });

  it("trusts only the country header the host sets", () => {
    assert.equal(currencyFromHeaders(new Headers({ "x-vercel-ip-country": "DE" })), "USD");
    assert.equal(currencyFromHeaders(new Headers({ "cf-ipcountry": "DE" })), "INR");
  });
});

describe("orders follow the buyer's country", () => {
  it("charges a Pass in dollars outside India and in rupees inside, whatever the browser asks for", async () => {
    const abroad: Seen = {};
    await handleCreateOrder(orderRequest({ planId: "pass_30", currency: "INR", amount: 1 }, "US"), orderDeps(abroad));
    assert.deepEqual([abroad.amount, abroad.currency, abroad.rowAmount, abroad.rowCurrency], [399, "USD", 399, "USD"]);

    const india: Seen = {};
    await handleCreateOrder(orderRequest({ planId: "pass_30", currency: "USD" }, "IN"), orderDeps(india));
    const rupees = usdToPaise(3.99);
    assert.deepEqual([india.amount, india.currency, india.rowAmount, india.rowCurrency], [rupees, "INR", rupees, "INR"]);
  });

  it("charges a Vault unlock the same way, and records the rupee listing price either way", async () => {
    const abroad: Seen = {};
    const response = await handleCreateOrder(orderRequest({ kind: "vault", experienceId: EXPERIENCE }, "US"), orderDeps(abroad));
    assert.equal(response.status, 200);
    assert.deepEqual([abroad.amount, abroad.currency, abroad.purchaseInr], [rupeesToChargeCents(499), "USD", 499]);

    const india: Seen = {};
    await handleCreateOrder(orderRequest({ kind: "vault", experienceId: EXPERIENCE }, "IN"), orderDeps(india));
    assert.deepEqual([india.amount, india.currency, india.purchaseInr], [49900, "INR", 499]);
  });
});

function paid(amountPaise: number, currency: string): PaymentRecord {
  return { id: "row_1", userId: USER, planId: "pass_30", amountPaise, currency, providerOrderId: "order_1", providerPaymentId: null, status: "created", grantedUntil: null };
}

function grantDeps(row: PaymentRecord, catalog: Catalog): GrantDeps {
  return {
    now: new Date("2026-12-16T10:00:00.000Z"),
    findByOrderId: async () => row,
    findByPaymentId: async () => null,
    claimCreated: async (_id, paymentId, until) => ({ ...row, status: "paid", providerPaymentId: paymentId, grantedUntil: until }),
    readExpiry: async () => null,
    writePremium: async () => {},
    resolvePlan: (planId) => resolvePassPlan(planId, "grant", (async () => ({ kind: "ok", value: catalog })) as never),
  };
}

const grant = (row: PaymentRecord, catalog: Catalog = fallbackCatalog()) =>
  grantPass({ providerOrderId: "order_1", providerPaymentId: "pay_1" }, grantDeps(row, catalog));

describe("granting a Pass paid in either currency", () => {
  it("accepts the price in each currency and rejects one currency's number in the other", async () => {
    assert.equal((await grant(paid(399, "USD"))).applied, true);
    assert.equal((await grant(paid(usdToPaise(3.99), "INR"))).applied, true);
    assert.equal((await grant(paid(29900, "INR"))).applied, true);
    await assert.rejects(grant(paid(399, "INR")));
    await assert.rejects(grant(paid(399, "EUR")));
    await assert.rejects(grant(paid(100, "USD")));
  });

  it("uses the currency to choose the current price", () => {
    assert.equal(chargeAmount(PASS_PLANS.pass_90, "USD"), 899);
    assert.equal(chargeAmount(PASS_PLANS.pass_90, "INR"), usdToPaise(8.99));
    assert.equal(isAcceptedPassAmount(PASS_PLANS.pass_90, usdToPaise(8.99), "USD"), false);
  });
});

describe("price note", () => {
  it("names the currency the buyer is charged in and states the tax wording", () => {
    assert.equal(passPriceNote("USD"), "Prices are shown and charged in US dollars, incl. of applicable taxes.");
    assert.equal(passPriceNote("INR"), "Prices are shown in US dollars and charged in rupees, incl. of applicable taxes.");
  });
});
