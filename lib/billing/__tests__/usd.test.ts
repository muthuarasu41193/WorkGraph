import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PASS_PLANS, isAcceptedPassAmount } from "../plans";
import {
  DEFAULT_USD_INR_RATE,
  formatRupeeCharge,
  formatUsdFromPaise,
  formatUsdFromRupees,
  parseUsdInrRate,
  paiseToUsdCents,
  usdToPaise,
  usdToRupees,
} from "../usd";

describe("usd pricing", () => {
  it("falls back to the default rate for missing or unusable values", () => {
    for (const raw of [undefined, "", "abc", "0", "-4"]) {
      assert.equal(parseUsdInrRate(raw), DEFAULT_USD_INR_RATE);
    }
    assert.equal(parseUsdInrRate("88.5"), 88.5);
  });

  it("charges a whole number of rupees", () => {
    assert.equal(usdToPaise(3.99) % 100, 0);
    assert.equal(usdToRupees(6), Math.round(6 * DEFAULT_USD_INR_RATE));
  });

  it("shows back exactly the dollar price that was set", () => {
    for (let dollars = 1; dollars <= 500; dollars += 1) {
      assert.equal(paiseToUsdCents(usdToPaise(dollars)), dollars * 100, `$${dollars}`);
    }
    assert.equal(paiseToUsdCents(usdToPaise(3.99)), 399);
    assert.equal(paiseToUsdCents(usdToPaise(8.99)), 899);
  });

  it("formats dollars, with cents only when needed", () => {
    assert.equal(formatUsdFromPaise(usdToPaise(6)), "$6");
    assert.equal(formatUsdFromPaise(usdToPaise(3.99)), "$3.99");
    assert.equal(formatUsdFromRupees(0), "$0");
  });

  it("states the rupee charge for checkout", () => {
    assert.equal(formatRupeeCharge(37900), "₹379");
    assert.equal(formatRupeeCharge(125000), "₹1,250");
  });
});

describe("Pass prices", () => {
  it("are set in dollars and converted for the charge", () => {
    assert.equal(PASS_PLANS.pass_30.usdCents, 399);
    assert.equal(PASS_PLANS.pass_90.usdCents, 899);
    assert.equal(PASS_PLANS.pass_30.amountPaise, usdToPaise(3.99));
  });

  it("still grants orders created at the old rupee prices", () => {
    assert.ok(isAcceptedPassAmount(PASS_PLANS.pass_30, 29900));
    assert.ok(isAcceptedPassAmount(PASS_PLANS.pass_90, 69900));
    assert.ok(isAcceptedPassAmount(PASS_PLANS.pass_30, PASS_PLANS.pass_30.amountPaise));
    assert.ok(!isAcceptedPassAmount(PASS_PLANS.pass_30, 100));
    assert.ok(!isAcceptedPassAmount(PASS_PLANS.pass_90, 29900));
  });
});
