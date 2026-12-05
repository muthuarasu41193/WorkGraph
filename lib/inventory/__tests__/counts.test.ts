import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { countryOf, familyOf, renderSummary, summarizeInventory, type InventoryRow } from "../counts";

const NOW = Date.parse("2026-12-05T00:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

function row(over: Partial<InventoryRow> = {}): InventoryRow {
  return {
    source: "greenhouse",
    external_id: "greenhouse:1",
    title: "Software Engineer",
    location: "",
    posted_at: daysAgo(1),
    ...over,
  };
}

describe("countryOf", () => {
  const cases: Array<[string, string]> = [
    ["Bengaluru, Karnataka", "IN"],
    ["Remote - India", "IN"],
    ["Indianapolis, Indiana", "US"],
    ["Indianapolis, IN", "US"],
    ["San Francisco, CA", "US"],
    ["Toronto, Canada", "CA"],
    ["London, UK", "GB"],
    ["Berlin, Germany", "DE"],
    ["Sydney, Australia", "AU"],
    ["Singapore", "SG"],
    ["Remote", "remote"],
    ["", "unknown"],
  ];
  for (const [location, expected] of cases) {
    it(`${location || "(blank)"} -> ${expected}`, () => {
      assert.equal(countryOf(row({ location })), expected);
    });
  }

  it("trusts the Adzuna country over the location text", () => {
    assert.equal(countryOf(row({ external_id: "adzuna:in:9" })), "IN");
    assert.equal(countryOf(row({ external_id: "adzuna:gb:9" })), "GB");
    assert.equal(countryOf(row({ external_id: "adzuna:fr:9", location: "Paris" })), "other");
  });
});

describe("familyOf", () => {
  it("uses the ranking families, adds finance for counting, else other", () => {
    assert.equal(familyOf("Talent Acquisition Partner"), "recruiting");
    assert.equal(familyOf("Account Executive, Enterprise"), "sales");
    assert.equal(familyOf("Senior Accountant"), "finance");
    assert.equal(familyOf("FP&A Manager"), "finance");
    assert.equal(familyOf("Warehouse Associate"), "other");
  });
});

describe("summarizeInventory", () => {
  const rows = [
    row({ title: "Recruiter", location: "Pune, India" }),
    row({ source: "lever", title: "Recruiter", posted_at: daysAgo(40) }),
    row({ source: "lever", title: "Accountant", posted_at: null }),
  ];

  it("counts breakdowns over live rows only", () => {
    const summary = summarizeInventory(rows, NOW);
    assert.equal(summary.total, 3);
    assert.equal(summary.live, 2);
    assert.equal(summary.stale, 1);
    assert.deepEqual(summary.bySource, { greenhouse: 1, lever: 1 });
    assert.deepEqual(summary.byCountry, { IN: 1, unknown: 1 });
    assert.deepEqual(summary.byFamily, { recruiting: 1, finance: 1 });
    assert.deepEqual(summary.familyByCountry, { recruiting: { IN: 1 }, finance: { unknown: 1 } });
  });

  it("renders markdown tables", () => {
    const text = renderSummary(summarizeInventory(rows, NOW));
    assert.match(text, /Live: 2 of 3/);
    assert.match(text, /\| recruiting \| 1 \|/);
  });
});
