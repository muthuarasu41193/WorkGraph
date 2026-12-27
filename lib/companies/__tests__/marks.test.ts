import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { companyMark } from "../marks";

describe("companyMark", () => {
  it("finds the mark for a listed company", () => {
    assert.equal(companyMark("Infosys")?.id, "infosys");
  });

  it("ignores case, punctuation and legal endings", () => {
    assert.equal(companyMark("  RAZORPAY Pvt. Ltd. ")?.id, "razorpay");
    assert.equal(companyMark("Accenture India")?.id, "accenture");
  });

  it("knows the short and long name of the same company", () => {
    assert.equal(companyMark("TCS")?.id, "tcs");
    assert.equal(companyMark("Tata Consultancy Services")?.id, "tcs");
  });

  it("never matches a different company by part of its name", () => {
    assert.equal(companyMark("Apple Leisure Group"), null);
    assert.equal(companyMark("Tata Motors"), null);
    assert.equal(companyMark("Metagenics"), null);
  });

  it("returns null for unknown or empty names", () => {
    assert.equal(companyMark("Capgemini"), null);
    assert.equal(companyMark("Amazon"), null);
    assert.equal(companyMark("   "), null);
  });
});
