import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  maskAccountNumber,
  maskPan,
  parsePayoutDetails,
  payoutHoldDays,
  payoutTotals,
  payoutsEnabled,
  planPayout,
  salePriceInr,
  toSale,
  VAULT_PAYOUT_MIN_INR,
  type SaleInput,
} from "../payouts";

const NOW = new Date("2026-12-24T12:00:00Z");
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const PAID = {
  status: "paid",
  amountPaise: 47200,
  currency: "INR",
  refundedPaise: 0,
  paidAt: daysAgo(30),
  orderedAt: daysAgo(2),
};

function sale(patch: Partial<SaleInput> = {}): SaleInput {
  return {
    purchaseId: "p1",
    experienceId: "e1",
    guide: "Acme, Analyst",
    purchasedAt: daysAgo(30),
    amountInr: 400,
    payment: PAID,
    refundRequest: null,
    payout: null,
    ...patch,
  };
}

const view = (patch: Partial<SaleInput> = {}) => toSale(sale(patch), { now: NOW, feeRate: 0.25 });

describe("payouts switch", () => {
  it("is off unless the value is true", () => {
    for (const value of [undefined, "", "false", "1", "yes"]) assert.equal(payoutsEnabled(value), false, String(value));
    assert.equal(payoutsEnabled("true"), true);
    assert.equal(payoutsEnabled(" TRUE "), true);
  });

  it("never holds a sale for less than the refund window", () => {
    assert.equal(payoutHoldDays(7), 14);
    assert.equal(payoutHoldDays(30), 30);
  });
});

describe("payout details", () => {
  const upi = { legalName: "Asha R. Kumar", pan: "abcpk1234f", method: "upi", upiId: "asha.k@okbank", acceptRules: true };
  const bank = { ...upi, method: "bank", upiId: "", accountNumber: "1234 5678 9012", ifsc: "hdfc0001234" };

  it("accepts a UPI ID and tidies the PAN", () => {
    const result = parsePayoutDetails(upi);
    assert.ok(result.ok);
    assert.deepEqual(result.value, {
      legalName: "Asha R. Kumar",
      pan: "ABCPK1234F",
      method: "upi",
      upiId: "asha.k@okbank",
      accountNumber: null,
      ifsc: null,
    });
  });

  it("accepts a bank account and drops any UPI ID", () => {
    const result = parsePayoutDetails({ ...bank, upiId: "asha@okbank" });
    assert.ok(result.ok);
    assert.equal(result.value.accountNumber, "123456789012");
    assert.equal(result.value.ifsc, "HDFC0001234");
    assert.equal(result.value.upiId, null);
  });

  it("names every field that is wrong and echoes no value back", () => {
    const result = parsePayoutDetails({ legalName: "A1", pan: "SECRET123", method: "bank", accountNumber: "12", ifsc: "x" });
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["acceptRules", "accountNumber", "ifsc", "legalName", "pan"]);
    assert.doesNotMatch(JSON.stringify(result.errors), /SECRET123/);
  });

  it("needs a method, a UPI ID and the rules ticked", () => {
    const none = parsePayoutDetails(null);
    assert.ok(!none.ok && none.errors.method);
    const noUpi = parsePayoutDetails({ ...upi, upiId: "asha" });
    assert.ok(!noUpi.ok && noUpi.errors.upiId);
    const unticked = parsePayoutDetails({ ...upi, acceptRules: "true" });
    assert.ok(!unticked.ok && unticked.errors.acceptRules);
  });

  it("masks PAN and account number to the last four", () => {
    assert.equal(maskPan("ABCPK1234F"), "••••••234F");
    assert.equal(maskAccountNumber("123456789012"), "••••9012");
  });
});

describe("price of a sale", () => {
  const paid = (amountPaise: number, currency = "INR") => ({ ...PAID, amountPaise, currency });

  it("is what the payment was for, before GST", () => {
    assert.equal(salePriceInr(400, paid(47200)), 400);
    assert.equal(salePriceInr(400, { ...paid(40000), orderedAt: "2026-12-10T00:00:00Z" }), 400); // before GST
  });

  it("ignores a stored amount the payment does not back", () => {
    // A buyer can write their own pending row, and the price can change before payment.
    assert.equal(salePriceInr(100000, paid(47200)), 400);
    assert.equal(salePriceInr(199, paid(47200)), 400);
    // 236 is 200 plus GST: a stored 236 must not read as a price from before GST.
    assert.equal(salePriceInr(236, paid(23600)), 200);
  });

  it("keeps the stored rupee amount for a dollar payment", () => {
    assert.equal(salePriceInr(400, paid(421, "USD")), 400);
    assert.ok(salePriceInr(100000, paid(421, "USD")) < 500);
  });
});

describe("sale state", () => {
  it("is ready after the hold, with the fee taken off", () => {
    const result = view();
    assert.equal(result.state, "ready");
    assert.deepEqual([result.priceInr, result.feeInr, result.keepInr], [400, 100, 300]);
  });

  it("is on hold for 14 days from payment, not from when the buyer started", () => {
    const result = view({ purchasedAt: daysAgo(60), payment: { ...PAID, paidAt: daysAgo(13) } });
    assert.equal(result.state, "on_hold");
    assert.equal(result.readyOn, new Date(NOW.getTime() + DAY).toISOString());
  });

  it("stays on hold while a refund request is undecided, or with no payment record", () => {
    assert.equal(view({ refundRequest: "open" }).state, "on_hold");
    assert.equal(view({ refundRequest: "approved" }).state, "on_hold");
    assert.equal(view({ payment: null }).state, "on_hold");
    assert.equal(view({ refundRequest: "denied" }).state, "ready");
  });

  it("is refunded from the request or from the payment, and keeps nothing", () => {
    for (const patch of [
      { refundRequest: "refunded" },
      { payment: { ...PAID, status: "refunded" } },
      { payment: { ...PAID, refundedPaise: 100 } },
    ]) {
      const result = view(patch);
      assert.equal(result.state, "refunded");
      assert.equal(result.keepInr, 0);
    }
  });

  it("shows what was actually paid, even if the fee changed later", () => {
    const payout = { paidOn: "2026-12-01", priceInr: 400, feeInr: 40, keepInr: 360, recovered: false };
    const paid = view({ payout });
    assert.equal(paid.state, "paid");
    assert.equal(paid.keepInr, 360);
    assert.equal(paid.paidOn, "2026-12-01");
    const clawed = view({ payout, refundRequest: "refunded" });
    assert.equal(clawed.state, "refunded");
    assert.equal(clawed.refundedAfterPayment, true);
    assert.equal(clawed.owedBackInr, 360);
    const settled = view({ payout: { ...payout, recovered: true }, refundRequest: "refunded" });
    assert.equal(settled.owedBackInr, 0);
  });
});

describe("totals and recording a payout", () => {
  const ready = (id: string) => view({ purchaseId: id });
  const held = view({ purchaseId: "h", refundRequest: "open" });
  const refunded = view({ purchaseId: "r", refundRequest: "refunded" });

  it("adds up by state and leaves refunds out of gross and net", () => {
    const totals = payoutTotals([ready("a"), ready("b"), held, refunded]);
    assert.equal(totals.readyInr, 600);
    assert.equal(totals.onHoldInr, 300);
    assert.equal(totals.paidInr, 0);
    assert.equal(totals.grossInr, 1200);
    assert.equal(totals.feeInr, 300);
    assert.equal(totals.netInr, 900);
    assert.equal(totals.meetsMinimum, true);
    assert.equal(payoutTotals([ready("a")]).shortByInr, VAULT_PAYOUT_MIN_INR - 300);
  });

  const input = { purchaseIds: ["a", "b"], expectedTotalInr: 600, deductedInr: 0 };
  const owed = view({
    purchaseId: "o",
    refundRequest: "refunded",
    payout: { paidOn: "2026-12-01", priceInr: 200, feeInr: 50, keepInr: 150, recovered: false },
  });

  it("pays exactly the sales that were shown", () => {
    const plan = planPayout([ready("a"), ready("b"), ready("later"), held, refunded], input);
    assert.ok(plan.ok);
    assert.deepEqual(plan.items.map((item) => item.purchase_id), ["a", "b"]);
    assert.equal(plan.sentInr, 600);
    assert.deepEqual(plan.recovered, []);
  });

  it("takes tax and money owed back off what is sent, once", () => {
    const plan = planPayout([ready("a"), ready("b"), owed], { ...input, deductedInr: 60.5 });
    assert.ok(plan.ok);
    assert.deepEqual(plan.recovered, ["o"]);
    assert.equal(plan.deductedInr, 210.5);
    assert.equal(plan.sentInr, 389.5);
  });

  it("refuses under the minimum, a changed list or total, or a bad deduction", () => {
    const both = [ready("a"), ready("b")];
    assert.equal(planPayout(both, { purchaseIds: ["a"], expectedTotalInr: 300, deductedInr: 0 }).ok, false);
    assert.equal(planPayout(both, { ...input, expectedTotalInr: 900 }).ok, false);
    assert.equal(planPayout(both, { ...input, purchaseIds: ["a", "h"] }).ok, false);
    assert.equal(planPayout(both, { ...input, purchaseIds: ["a", "a"] }).ok, false);
    assert.equal(planPayout(both, { ...input, deductedInr: -1 }).ok, false);
    assert.equal(planPayout(both, { ...input, deductedInr: 600 }).ok, false);
    assert.equal(planPayout([], input).ok, false);
  });
});
