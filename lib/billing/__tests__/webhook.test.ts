import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { grantPass, type GrantDeps } from "../grant";
import { handleWebhook } from "../handlers";
import { getPlan, PASS_PLANS } from "../plans";
import { applyRefund, type PaidCoverage, type RefundDeps, type RefundPayment, type RefundUpdate } from "../refund";
import { hmacSha256Hex } from "../signature";
import type { RecordResult, WebhookEventStatus, WebhookEventStore, WebhookProcessDeps } from "../webhook";

const USER = "11111111-1111-4111-8111-111111111111";
const SECRET = "test_webhook_secret";
const DAY = 86_400_000;
const NOW = new Date("2026-03-01T00:00:00.000Z");
const FULL = PASS_PLANS.pass_30.amountPaise;

type Deps = WebhookProcessDeps & { webhookSecret: () => string };

function row(overrides: Partial<RefundPayment> = {}): RefundPayment {
  return {
    id: "row-1",
    userId: USER,
    planId: "pass_30",
    amountPaise: FULL,
    currency: "INR",
    providerOrderId: "order_1",
    providerPaymentId: null,
    status: "created",
    grantedUntil: null,
    refundedAt: null,
    refundAmountPaise: null,
    ...overrides,
  };
}

/** One in-memory database for payments, the profile expiry and the event log. */
function world(options: { rows?: RefundPayment[]; expiry?: Date | null; eventLog?: "ok" | "missing" | "error" } = {}) {
  const rows = options.rows ?? [row()];
  const state = { expiry: options.expiry ?? null, events: new Map<string, WebhookEventStatus>(), grants: 0, log: options.eventLog ?? "ok" };

  const events: WebhookEventStore = {
    async record(input): Promise<RecordResult> {
      if (state.log === "missing") return { kind: "missing" };
      if (state.log === "error") return { kind: "error" };
      const existing = state.events.get(input.eventId);
      if (existing) return { kind: "duplicate", status: existing };
      state.events.set(input.eventId, "received");
      return { kind: "new" };
    },
    async finish(eventId, status) {
      state.events.set(eventId, status);
    },
  };

  const grantDeps: GrantDeps = {
    now: NOW,
    findByOrderId: async (id) => rows.find((r) => r.providerOrderId === id) ?? null,
    findByPaymentId: async (id) => rows.find((r) => r.providerPaymentId === id) ?? null,
    claimCreated: async (rowId, paymentId, grantedUntil) => {
      const target = rows.find((r) => r.id === rowId);
      if (!target || (target.status !== "created" && target.status !== "failed")) return null;
      target.status = "paid";
      target.providerPaymentId = paymentId;
      target.grantedUntil = grantedUntil;
      return { ...target };
    },
    readExpiry: async () => state.expiry,
    writePremium: async (_user, until) => {
      const next = new Date(until);
      if (!state.expiry || next > state.expiry) state.expiry = next;
    },
  };

  const refundDeps: RefundDeps = {
    now: NOW,
    findTarget: async (paymentId, orderId) => {
      const found =
        rows.find((r) => r.providerPaymentId === paymentId) ?? rows.find((r) => orderId !== null && r.providerOrderId === orderId);
      return found ? { ...found } : null;
    },
    updateRefund: async (u: RefundUpdate) => {
      const target = rows.find((r) => r.id === u.rowId);
      if (!target || target.status !== u.expectStatus) return null;
      target.status = u.status;
      target.refundAmountPaise = u.refundAmountPaise;
      target.refundedAt = u.refundedAt;
      if (u.providerPaymentId) target.providerPaymentId = u.providerPaymentId;
      return { ...target };
    },
    revertRefund: async (before) => {
      const target = rows.find((r) => r.id === before.id);
      if (target) Object.assign(target, before);
    },
    listOtherPaid: async (_user, exclude): Promise<PaidCoverage[]> =>
      rows.filter((r) => r.status === "paid" && r.id !== exclude).map((r) => ({ planId: r.planId, grantedUntil: r.grantedUntil })),
    readExpiry: async () => state.expiry,
    lowerExpiry: async (_user, expected, next) => {
      if (!state.expiry || state.expiry.getTime() !== expected.getTime()) return false;
      state.expiry = next;
      return true;
    },
    resolvePlan: async (id) => {
      const plan = getPlan(id);
      return plan ? { kind: "ok", plan } : { kind: "unknown" };
    },
  };

  const deps: Deps = {
    webhookSecret: () => SECRET,
    grant: async (input) => {
      state.grants += 1;
      const result = await grantPass(input, grantDeps);
      return { ...result, kind: "pass" as const };
    },
    events,
    markFailed: async (orderId) => {
      const target = rows.find((r) => r.providerOrderId === orderId);
      if (!target || target.status !== "created") return false;
      target.status = "failed";
      return true;
    },
    refund: (input) => applyRefund(input, refundDeps),
  };
  return { rows, state, deps, refundDeps };
}

function send(deps: Deps, event: unknown, eventId: string | null = "evt_1") {
  const raw = JSON.stringify(event);
  const headers: Record<string, string> = { "x-razorpay-signature": hmacSha256Hex(SECRET, raw) };
  if (eventId) headers["x-razorpay-event-id"] = eventId;
  return handleWebhook(new Request("http://localhost/api/billing/razorpay/webhook", { method: "POST", headers, body: raw }), deps);
}

const captured = { event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: "order_1" } } } };
const failed = { event: "payment.failed", payload: { payment: { entity: { id: "pay_x", order_id: "order_1" } } } };
function refundEvent(amount: number, extra: { cumulative?: number; name?: string } = {}) {
  return {
    event: extra.name ?? "refund.processed",
    payload: {
      refund: { entity: { id: "rfnd_1", payment_id: "pay_1", amount, status: "processed" } },
      payment: { entity: { id: "pay_1", order_id: "order_1", ...(extra.cumulative !== undefined ? { amount_refunded: extra.cumulative } : {}) } },
    },
  };
}

describe("webhook event log", () => {
  it("handles each event id once: a repeat answers 200 and grants nothing more", async () => {
    const w = world();
    assert.equal((await send(w.deps, captured, "evt_a")).status, 200);
    assert.equal(w.state.grants, 1);
    assert.equal((await send(w.deps, captured, "evt_a")).status, 200);
    assert.equal(w.state.grants, 1);
    assert.equal(w.state.events.get("evt_a"), "processed");
  });

  it("processes an event again when its first attempt failed (provider retry)", async () => {
    const w = world();
    const grant = w.deps.grant;
    let calls = 0;
    w.deps.grant = async (input) => {
      calls += 1;
      if (calls === 1) throw new Error("db down");
      return grant(input);
    };
    assert.equal((await send(w.deps, captured, "evt_r")).status, 500);
    assert.equal(w.state.events.get("evt_r"), "failed");
    assert.equal((await send(w.deps, captured, "evt_r")).status, 200);
    assert.equal(w.rows[0].status, "paid");
  });

  it("an unreadable event log never blocks a real payment", async () => {
    const w = world({ eventLog: "error" });
    assert.equal((await send(w.deps, captured)).status, 200);
    assert.equal(w.rows[0].status, "paid");
  });

  it("an unreadable event log makes other events retry instead of guessing", async () => {
    const w = world({ eventLog: "error" });
    assert.equal((await send(w.deps, refundEvent(FULL))).status, 500);
  });

  it("legacy mode (log table missing): captures still grant, failed and refund events change nothing", async () => {
    const w = world({ eventLog: "missing", expiry: null });
    assert.equal((await send(w.deps, captured)).status, 200);
    assert.equal(w.rows[0].status, "paid");
    const expiry = w.state.expiry;
    assert.equal((await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_2")).status, 200);
    assert.equal((await send(w.deps, failed, "evt_3")).status, 200);
    assert.equal(w.rows[0].status, "paid");
    assert.equal(w.state.expiry?.getTime(), expiry?.getTime());
  });

  it("without the event id header the capture still works", async () => {
    const w = world();
    assert.equal((await send(w.deps, captured, null)).status, 200);
    assert.equal(w.rows[0].status, "paid");
  });

  it("ignores unknown events and malformed payloads with 200", async () => {
    const w = world();
    assert.equal((await send(w.deps, { event: "settlement.processed", payload: {} }, "e1")).status, 200);
    assert.equal((await send(w.deps, { event: "refund.processed", payload: { refund: { entity: { amount: "x" } } } }, "e2")).status, 200);
    assert.equal(w.state.events.get("e1"), "ignored");
    assert.equal(w.rows[0].status, "created");
  });
});

describe("payment.failed", () => {
  it("marks a created payment failed, and a later successful payment on the same order still works", async () => {
    const w = world();
    await send(w.deps, failed, "evt_f");
    assert.equal(w.rows[0].status, "failed");
    await send(w.deps, captured, "evt_c");
    assert.equal(w.rows[0].status, "paid");
    assert.ok(w.state.expiry);
  });

  it("never downgrades a paid payment (failed event arriving late)", async () => {
    const w = world();
    await send(w.deps, captured, "evt_c");
    await send(w.deps, failed, "evt_f");
    assert.equal(w.rows[0].status, "paid");
  });
});

describe("refunds", () => {
  it("full refund of an applied Pass removes only that payment's days", async () => {
    const w = world({ expiry: new Date(NOW.getTime() + 100 * DAY) });
    await send(w.deps, captured, "evt_c");
    assert.equal(w.state.expiry!.getTime(), NOW.getTime() + 130 * DAY);
    await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_r");
    assert.equal(w.rows[0].status, "refunded");
    assert.equal(w.rows[0].refundAmountPaise, FULL);
    assert.ok(w.rows[0].refundedAt);
    assert.equal(w.state.expiry!.getTime(), NOW.getTime() + 100 * DAY);
  });

  it("never goes below now", async () => {
    const w = world();
    await send(w.deps, captured, "evt_c");
    w.state.expiry = new Date(NOW.getTime() + 5 * DAY);
    await send(w.deps, refundEvent(FULL), "evt_r");
    assert.equal(w.state.expiry.getTime(), NOW.getTime());
  });

  it("keeps the unused days of another paid Pass", async () => {
    const other = row({ id: "row-0", providerOrderId: "order_0", providerPaymentId: "pay_0", status: "paid", grantedUntil: new Date(NOW.getTime() + 60 * DAY).toISOString() });
    const w = world({ rows: [other, row()], expiry: new Date(NOW.getTime() + 30 * DAY) });
    await send(w.deps, captured, "evt_c"); // expiry is now 60 days out
    await send(w.deps, refundEvent(FULL), "evt_r");
    assert.equal(w.state.expiry!.getTime(), NOW.getTime() + 30 * DAY);
  });

  it("a partial refund is recorded and removes no days", async () => {
    const w = world();
    await send(w.deps, captured, "evt_c");
    const expiry = w.state.expiry!.getTime();
    await send(w.deps, refundEvent(10000, { cumulative: 10000 }), "evt_r");
    assert.equal(w.rows[0].status, "paid");
    assert.equal(w.rows[0].refundAmountPaise, 10000);
    assert.equal(w.state.expiry!.getTime(), expiry);
  });

  it("partial refunds that add up to the price count as a full refund", async () => {
    const w = world();
    await send(w.deps, captured, "evt_c");
    await send(w.deps, refundEvent(10000, { cumulative: 10000 }), "evt_r1");
    await send(w.deps, refundEvent(FULL - 10000, { cumulative: FULL }), "evt_r2");
    assert.equal(w.rows[0].status, "refunded");
    assert.equal(w.state.expiry!.getTime(), NOW.getTime());
  });

  it("a duplicate refund with a new event id does not remove days twice", async () => {
    const w = world({ expiry: new Date(NOW.getTime() + 100 * DAY) });
    await send(w.deps, captured, "evt_c");
    await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_r1");
    await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_r2");
    assert.equal(w.state.expiry!.getTime(), NOW.getTime() + 100 * DAY);
  });

  it("refund before capture: no days are ever granted and the late capture is acknowledged", async () => {
    const w = world();
    assert.equal((await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_r")).status, 200);
    assert.equal(w.rows[0].status, "refunded");
    assert.equal(w.state.expiry, null);
    assert.equal((await send(w.deps, captured, "evt_c")).status, 200);
    assert.equal(w.rows[0].status, "refunded");
    assert.equal(w.state.expiry, null);
  });

  it("a partial refund before capture does not stop the grant", async () => {
    const w = world();
    await send(w.deps, refundEvent(10000, { cumulative: 10000 }), "evt_r");
    assert.equal(w.rows[0].status, "created");
    await send(w.deps, captured, "evt_c");
    assert.equal(w.rows[0].status, "paid");
  });

  it("refund.created changes nothing (money has not moved yet)", async () => {
    const w = world();
    await send(w.deps, captured, "evt_c");
    await send(w.deps, refundEvent(FULL, { name: "refund.created" }), "evt_r");
    assert.equal(w.rows[0].status, "paid");
  });

  it("a refund for a payment we do not know is acknowledged and changes nothing", async () => {
    const w = world({ rows: [] });
    assert.equal((await send(w.deps, refundEvent(FULL), "evt_r")).status, 200);
    assert.equal(w.state.events.get("evt_r"), "ignored");
  });

  it("vault payments only get their status recorded", async () => {
    const vaultPlan = "vault:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const w = world({
      rows: [row({ planId: vaultPlan, status: "paid", providerPaymentId: "pay_1" })],
      expiry: new Date(NOW.getTime() + 20 * DAY),
    });
    await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_r");
    assert.equal(w.rows[0].status, "refunded");
    assert.equal(w.state.expiry!.getTime(), NOW.getTime() + 20 * DAY);
  });

  it("answers 500 and restores the payment when the days cannot be removed, so the retry can finish", async () => {
    const w = world({ expiry: new Date(NOW.getTime() + 100 * DAY) });
    await send(w.deps, captured, "evt_c");
    w.deps.refund = (input) => applyRefund(input, { ...w.refundDeps, lowerExpiry: async () => false });
    assert.equal((await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_r")).status, 500);
    assert.equal(w.rows[0].status, "paid");
    assert.equal(w.state.events.get("evt_r"), "failed");
    w.deps.refund = (input) => applyRefund(input, w.refundDeps);
    assert.equal((await send(w.deps, refundEvent(FULL, { cumulative: FULL }), "evt_r")).status, 200);
    assert.equal(w.rows[0].status, "refunded");
    assert.equal(w.state.expiry!.getTime(), NOW.getTime() + 100 * DAY);
  });

  it("the verify path refuses a refunded payment", async () => {
    const w = world({ rows: [row({ status: "refunded", providerPaymentId: "pay_1" })] });
    await assert.rejects(
      () => w.deps.grant({ providerOrderId: "order_1", providerPaymentId: "pay_1" }),
      (error: { code?: string }) => error.code === "payment_refunded",
    );
  });
});

describe("webhook signature", () => {
  it("still rejects a forged body and records nothing", async () => {
    const w = world();
    const raw = JSON.stringify(captured);
    const response = await handleWebhook(
      new Request("http://localhost/x", { method: "POST", headers: { "x-razorpay-signature": hmacSha256Hex("wrong", raw), "x-razorpay-event-id": "evt_z" }, body: raw }),
      w.deps,
    );
    assert.equal(response.status, 400);
    assert.equal(w.state.events.size, 0);
    assert.equal(w.state.grants, 0);
  });
});
