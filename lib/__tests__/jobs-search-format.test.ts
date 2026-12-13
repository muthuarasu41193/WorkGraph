import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { companyKey } from "../jobs-search/filters";
import { ageLabel, initials, payLabel } from "../jobs-search/format";

const now = Date.parse("2026-12-11T12:00:00Z");

describe("payLabel", () => {
  it("shows the posting's own currency and period", () => {
    assert.equal(payLabel({ min: 90000, max: 110000, currency: "USD", period: "year" }), "$90K – $110K a year");
    assert.equal(payLabel({ min: 1500000, max: 1500000, currency: "INR", period: "year" }), "₹15L a year");
    assert.equal(payLabel({ min: 45, max: 60, currency: "USD", period: "hour" }), "$45 – $60 an hour");
  });

  it("is null when no pay is stated", () => {
    assert.equal(payLabel(null), null);
  });
});

describe("ageLabel", () => {
  it("counts in days, weeks and months", () => {
    assert.equal(ageLabel("2026-12-11T01:00:00Z", now), "Today");
    assert.equal(ageLabel("2026-12-10T01:00:00Z", now), "1 day ago");
    assert.equal(ageLabel("2026-11-27T01:00:00Z", now), "2 weeks ago");
    assert.equal(ageLabel("2026-10-01T01:00:00Z", now), "2 months ago");
    assert.equal(ageLabel(null, now), "Date not given");
  });
});

describe("initials and companyKey", () => {
  it("takes up to two initials", () => {
    assert.equal(initials("Beta Labs GmbH"), "BL");
    assert.equal(initials("stripe"), "S");
    assert.equal(initials("  "), "?");
  });

  it("matches the database key", () => {
    assert.equal(companyKey("  Monday.com "), "monday com");
  });
});
