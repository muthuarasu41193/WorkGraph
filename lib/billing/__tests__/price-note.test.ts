import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PASS_PRICE_NOTE, PASS_TAX_STATEMENT, passPriceNote } from "../plans.ts";

describe("passPriceNote", () => {
  it("states the founder's tax wording after the currency note", () => {
    assert.equal(PASS_TAX_STATEMENT, "incl. of applicable taxes");
    assert.equal(
      passPriceNote(),
      "Prices are shown in US dollars and charged in rupees, incl. of applicable taxes.",
    );
  });

  it("keeps the neutral currency sentence and ends with one full stop", () => {
    assert.ok(passPriceNote().startsWith(PASS_PRICE_NOTE.replace(/\.$/, "")));
    assert.ok(passPriceNote().endsWith("."));
    assert.ok(!passPriceNote().endsWith(".."));
  });
});
