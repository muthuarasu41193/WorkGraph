import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pass90Savings, passPlanIdForPeriod } from "../pricing-display";
import { PASS_PLANS } from "../plans";

describe("pricing-display", () => {
  it("maps monthly and annual toggles to catalog Pass ids", () => {
    assert.equal(passPlanIdForPeriod("monthly"), "pass_30");
    assert.equal(passPlanIdForPeriod("annual"), "pass_90");
  });

  it("computes 90-day savings against three 30-day Passes, in paise", () => {
    assert.equal(pass90Savings(PASS_PLANS.pass_30.basePaise, PASS_PLANS.pass_90.basePaise), 49800);
    assert.equal(pass90Savings(100, 900), 0);
  });
});
