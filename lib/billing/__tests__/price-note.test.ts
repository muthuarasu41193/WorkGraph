import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PASS_PRICE_NOTE, passPriceNote } from "../plans.ts";

describe("passPriceNote", () => {
  it("says prices are in rupees plus 18% GST added at checkout", () => {
    assert.equal(passPriceNote(), PASS_PRICE_NOTE);
    assert.match(passPriceNote(), /Indian rupees/);
    assert.match(passPriceNote(), /plus 18% GST/);
    assert.ok(passPriceNote().endsWith("."));
  });
});
