import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sellerPriceField, sellerPriceRupees, usdToRupees } from "../usd";

describe("seller price field", () => {
  it("starts a new guide at $6", () => {
    assert.equal(sellerPriceField(undefined), "6");
  });

  it("shows an older rupee price as dollars and cents", () => {
    assert.equal(sellerPriceField(499), "5.25");
    assert.equal(sellerPriceField(usdToRupees(12)), "12");
  });

  it("never changes a saved price the seller did not edit", () => {
    assert.equal(sellerPriceRupees("5.25", 499), 499);
  });

  it("converts an edited price in whole dollars", () => {
    assert.equal(sellerPriceRupees("8", 499), usdToRupees(8));
    assert.equal(sellerPriceRupees("7.6", undefined), usdToRupees(8));
  });

  it("falls back to the default for an empty or unusable price", () => {
    for (const input of ["", "0", "-3", "abc"]) {
      assert.equal(sellerPriceRupees(input, undefined), usdToRupees(6), input);
    }
  });
});
