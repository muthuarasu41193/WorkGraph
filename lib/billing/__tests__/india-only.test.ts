import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleCreateOrder } from "../handlers.ts";
import { buyingOpenFrom, CHECKOUT_CLOSED_MESSAGE } from "../region.ts";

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

describe("buying is open in India only", () => {
  it("reads only the country header the host sets, and stays open when the country is unknown", () => {
    for (const value of ["IN", " in ", "", "XX", "India"]) {
      assert.equal(buyingOpenFrom(new Headers({ "x-vercel-ip-country": value })), true, value);
    }
    assert.equal(buyingOpenFrom(new Headers()), true);
    assert.equal(buyingOpenFrom(new Headers({ "cf-ipcountry": "US" })), true);
    assert.equal(buyingOpenFrom(new Headers({ "x-vercel-ip-country": "US" })), false);
  });

  it("takes Pass and Vault orders from India, in rupees", async () => {
    for (const body of [{ planId: "pass_30" }, { kind: "vault", experienceId: EXPERIENCE }]) {
      const seen: Seen = {};
      const response = await handleCreateOrder(orderRequest(body, "IN"), orderDeps(seen));
      assert.equal(response.status, 200);
      assert.equal(seen.currency, "INR");
    }
  });

  it("refuses both kinds of order from another country and records nothing", async () => {
    for (const body of [{ planId: "pass_30" }, { kind: "vault", experienceId: EXPERIENCE }]) {
      const seen: Seen = {};
      const response = await handleCreateOrder(orderRequest(body, "US"), orderDeps(seen));
      assert.equal(response.status, 403);
      assert.equal(((await response.json()) as { error: string }).error, CHECKOUT_CLOSED_MESSAGE);
      assert.deepEqual(seen, {});
    }
  });
});
