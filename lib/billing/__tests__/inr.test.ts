import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isAcceptedVaultAmount } from "../grant-vault";
import {
  chargeBreakdown,
  chargeBreakdownFromRupees,
  formatChargeLine,
  formatInr,
  formatListedPrice,
  formatPaymentAmount,
  toRupeePaise,
} from "../inr";
import { PASS_PLANS, isAcceptedPassAmount } from "../plans";
import { DEFAULT_USD_INR_RATE } from "../usd";

describe("GST on charges", () => {
  it("adds 18% to the listed price, in whole paise", () => {
    assert.deepEqual(chargeBreakdownFromRupees(499), { basePaise: 49900, gstPaise: 8982, totalPaise: 58882 });
    assert.deepEqual(chargeBreakdownFromRupees(999), { basePaise: 99900, gstPaise: 17982, totalPaise: 117882 });
    assert.equal(chargeBreakdown(1).totalPaise, 1);
  });

  it("charges nothing for a missing or unusable price", () => {
    for (const bad of [0, -5, Number.NaN]) assert.equal(chargeBreakdownFromRupees(bad).totalPaise, 0);
  });

  it("formats rupees with paise only when needed", () => {
    assert.equal(formatInr(499), "₹499");
    assert.equal(formatListedPrice(49900), "₹499 + GST");
    assert.equal(formatChargeLine(49900), "₹588.82 (₹499 + ₹89.82 GST)");
  });
});

describe("Pass prices", () => {
  it("are ₹499 and ₹999 before GST and charged in rupees with GST", () => {
    assert.equal(PASS_PLANS.pass_30.basePaise, 49900);
    assert.equal(PASS_PLANS.pass_90.basePaise, 99900);
    assert.equal(PASS_PLANS.pass_30.amountPaise, 58882);
    assert.equal(PASS_PLANS.pass_90.amountPaise, 117882);
    assert.equal(PASS_PLANS.pass_30.currency, "INR");
  });

  it("accept the current charge, earlier rupee orders and open dollar orders, and nothing else", () => {
    const plan = PASS_PLANS.pass_30;
    assert.ok(isAcceptedPassAmount(plan, 58882, "INR"));
    assert.ok(isAcceptedPassAmount(plan, 29900, "INR"));
    assert.ok(isAcceptedPassAmount(plan, 399, "USD"));
    assert.ok(!isAcceptedPassAmount(plan, 49900, "INR"), "the price without GST is not a valid charge");
    assert.ok(!isAcceptedPassAmount(plan, 399, "INR"));
    assert.ok(!isAcceptedPassAmount(plan, 58882, "USD"));
    assert.ok(!isAcceptedPassAmount(plan, 58882, "EUR"));
    assert.ok(!isAcceptedPassAmount(PASS_PLANS.pass_90, 58882, "INR"));
  });
});

describe("Vault amounts", () => {
  it("accept price plus GST, the bare earlier price, and the old dollar charge", () => {
    assert.ok(isAcceptedVaultAmount(58882, "INR", 499));
    assert.ok(isAcceptedVaultAmount(49900, "INR", 499));
    assert.ok(isAcceptedVaultAmount(525, "USD", 499));
    assert.ok(!isAcceptedVaultAmount(100, "INR", 499));
    assert.ok(!isAcceptedVaultAmount(58882, "EUR", 499));
  });
});

describe("payment rows", () => {
  it("formats each row in its own currency and converts old dollar rows for totals", () => {
    assert.equal(formatPaymentAmount(58882, "INR"), "₹588.82");
    assert.equal(formatPaymentAmount(399, "USD"), "$3.99");
    assert.equal(toRupeePaise(399, "USD"), 399 * DEFAULT_USD_INR_RATE);
    assert.equal(toRupeePaise(58882, "INR"), 58882);
    assert.equal(toRupeePaise(58882, undefined), 58882);
  });
});
