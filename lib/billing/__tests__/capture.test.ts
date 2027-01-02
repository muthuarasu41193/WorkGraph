/** Money is only collected once a payment is captured. An authorized payment is refunded by Razorpay. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BillingError } from "../errors";
import { handleVerifyPayment } from "../handlers";
import { createRazorpayOrder, ensurePaymentCaptured } from "../razorpay-api";
import { hmacSha256Hex } from "../signature";

const KEYS = { keyId: "rzp_test_public", keySecret: "test_key_secret" };
const INPUT = { ...KEYS, orderId: "order_1", paymentId: "pay_1" };

const payment = (status: string, orderId = "order_1") => ({
  id: "pay_1",
  order_id: orderId,
  amount: 58882,
  currency: "INR",
  status,
});

/** Answers each request with the next reply and remembers what was asked. */
function razorpay(...replies: Array<{ status?: number; body: unknown } | "offline">) {
  const calls: Array<{ method: string; url: string; body: string }> = [];
  const fetchImpl = (async (url: unknown, init?: RequestInit) => {
    calls.push({ method: init?.method ?? "GET", url: String(url), body: String(init?.body ?? "") });
    const reply = replies.shift();
    if (!reply || reply === "offline") throw new Error("network");
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const hasCode = (code: string) => (error: unknown) => error instanceof BillingError && error.code === code;

describe("new orders", () => {
  it("ask Razorpay to capture automatically", async () => {
    const api = razorpay({ body: { id: "order_1", amount: 58882, currency: "INR" } });
    await createRazorpayOrder(
      { ...KEYS, amountPaise: 58882, currency: "INR", receipt: "r1", notes: { user_id: "u", plan_id: "pass_30" } },
      api.fetchImpl,
    );
    assert.deepEqual(JSON.parse(api.calls[0].body).payment, {
      capture: "automatic",
      capture_options: { automatic_expiry_period: 7200, manual_expiry_period: 7200, refund_speed: "normal" },
    });
  });
});

describe("ensurePaymentCaptured", () => {
  it("accepts a captured payment without capturing again", async () => {
    const api = razorpay({ body: payment("captured") });
    await ensurePaymentCaptured(INPUT, api.fetchImpl);
    assert.equal(api.calls.length, 1);
    assert.equal(api.calls[0].url, "https://api.razorpay.com/v1/payments/pay_1");
  });

  it("captures an authorized payment for its full amount", async () => {
    const api = razorpay({ body: payment("authorized") }, { body: payment("captured") });
    await ensurePaymentCaptured(INPUT, api.fetchImpl);
    assert.equal(api.calls[1].method, "POST");
    assert.equal(api.calls[1].url, "https://api.razorpay.com/v1/payments/pay_1/capture");
    assert.deepEqual(JSON.parse(api.calls[1].body), { amount: 58882, currency: "INR" });
  });

  it("accepts a payment that Razorpay captured while we were capturing it", async () => {
    const api = razorpay(
      { body: payment("authorized") },
      { status: 400, body: { error: { description: "already captured" } } },
      { body: payment("captured") },
    );
    await ensurePaymentCaptured(INPUT, api.fetchImpl);
    assert.equal(api.calls.length, 3);
  });

  it("refuses when the capture fails and the payment stays authorized", async () => {
    const api = razorpay({ body: payment("authorized") }, { status: 500, body: {} }, { body: payment("authorized") });
    await assert.rejects(ensurePaymentCaptured(INPUT, api.fetchImpl), hasCode("capture_pending"));
  });

  it("refuses when Razorpay cannot be reached", async () => {
    await assert.rejects(ensurePaymentCaptured(INPUT, razorpay("offline").fetchImpl), hasCode("capture_pending"));
  });

  it("refuses a payment that belongs to another order", async () => {
    const api = razorpay({ body: payment("captured", "order_other") });
    await assert.rejects(ensurePaymentCaptured(INPUT, api.fetchImpl), hasCode("payment_not_collected"));
  });

  for (const status of ["failed", "refunded", "created"]) {
    it(`refuses a ${status} payment`, async () => {
      const api = razorpay({ body: payment(status) });
      await assert.rejects(ensurePaymentCaptured(INPUT, api.fetchImpl), hasCode("payment_not_collected"));
    });
  }
});

describe("verify route", () => {
  it("grants nothing when the money was not collected", async () => {
    let granted = false;
    const response = await handleVerifyPayment(
      new Request("http://localhost/api/billing/razorpay/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpay_order_id: "order_1",
          razorpay_payment_id: "pay_1",
          razorpay_signature: hmacSha256Hex(KEYS.keySecret, "order_1|pay_1"),
        }),
      }),
      {
        getSessionUser: async () => ({ id: "11111111-1111-4111-8111-111111111111" }),
        keySecret: () => KEYS.keySecret,
        confirmCapture: async () => {
          throw new BillingError("Your payment is still being confirmed.", 502, "capture_pending");
        },
        grant: async () => {
          granted = true;
          return { grantedUntil: "2027-01-01T00:00:00.000Z", applied: true };
        },
      },
    );
    assert.equal(response.status, 502);
    assert.equal(granted, false);
  });
});
