import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEFAULT_USD_INR_RATE, formatUsdCharge, legacyUsdCentsForRupees, parseUsdInrRate } from "../usd";

describe("usd helpers (cost conversion and old dollar payments)", () => {
  it("falls back to the default rate for missing or unusable values", () => {
    for (const raw of [undefined, "", "abc", "0", "-4"]) {
      assert.equal(parseUsdInrRate(raw), DEFAULT_USD_INR_RATE);
    }
    assert.equal(parseUsdInrRate("88.5"), 88.5);
  });

  it("formats an old dollar charge from cents", () => {
    assert.equal(formatUsdCharge(399), "$3.99");
    assert.equal(formatUsdCharge(900), "$9");
  });

  it("works out what the old dollar checkout charged for a rupee price", () => {
    assert.equal(legacyUsdCentsForRupees(499), 525);
    assert.equal(legacyUsdCentsForRupees(0), 0);
    assert.equal(legacyUsdCentsForRupees(Number.NaN), 0);
  });
});
