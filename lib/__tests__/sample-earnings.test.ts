import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  EARNINGS_RANGES,
  SAMPLE_EARNINGS,
  SAMPLE_GUIDES,
  SAMPLE_PAISE_PER_UNLOCK,
  barHeightPercent,
  cumulativePaise,
  linePath,
  summarizeEarnings,
} from "../marketing/sample-earnings";

describe("sample earnings dashboard data", () => {
  it("derives the headline totals from the chart points, so they cannot disagree", () => {
    for (const range of EARNINGS_RANGES) {
      const points = SAMPLE_EARNINGS[range.id];
      const summary = summarizeEarnings(points);
      assert.equal(summary.paise, points.reduce((sum, point) => sum + point.paise, 0));
      assert.equal(summary.unlocks, points.reduce((sum, point) => sum + point.unlocks, 0));
      assert.equal(summary.views, points.reduce((sum, point) => sum + point.views, 0));
    }
  });

  it("is priced in rupees, with no dollar amounts", () => {
    assert.equal(SAMPLE_PAISE_PER_UNLOCK, 35_000);
    const component = ["EarningsDashboardDemo", "earnings-parts"]
      .map((name) => readFileSync(`components/marketing/home/${name}.tsx`, "utf8"))
      .join("\n");
    assert.match(component, /formatInr\b/);
    assert.doesNotMatch(component, /usd|cents/i);
  });

  it("grows with a longer range", () => {
    const [month, quarter, year] = EARNINGS_RANGES.map((range) => summarizeEarnings(SAMPLE_EARNINGS[range.id]).paise);
    assert.ok(month < quarter);
    assert.ok(quarter < year);
  });

  it("splits the 30 day total across the sample guides", () => {
    const guides = SAMPLE_GUIDES.reduce((sum, guide) => sum + guide.paise, 0);
    assert.equal(guides, summarizeEarnings(SAMPLE_EARNINGS["30d"]).paise);
  });

  it("scales bars to the tallest one and survives an empty series", () => {
    assert.equal(barHeightPercent(50, 100), 50);
    assert.equal(barHeightPercent(100, 100), 100);
    assert.equal(barHeightPercent(0, 0), 0);
  });

  it("shows software roles at large tech companies and says there is no affiliation", () => {
    const titles = SAMPLE_GUIDES.map((guide) => guide.title).join("\n");
    for (const company of [/Google/, /Amazon/, /Meta \(Facebook\)/]) assert.match(titles, company);
    const component = readFileSync("components/marketing/home/EarningsDashboardDemo.tsx", "utf8");
    assert.match(component, /not affiliated with or endorsed by/i);
    assert.match(component, /covered\s+by\s+an\s+NDA/i);
  });

  it("builds a running total that ends at the range total", () => {
    const points = SAMPLE_EARNINGS["30d"];
    const totals = cumulativePaise(points);
    assert.equal(totals.length, points.length);
    assert.equal(totals[0], points[0].paise);
    assert.equal(totals[totals.length - 1], summarizeEarnings(points).paise);
  });

  it("draws a line from the left edge to the top right corner", () => {
    assert.equal(linePath([0, 50, 100], 100, 40), "M0,40 L50,20 L100,0");
    assert.equal(linePath([], 100, 40), "");
    assert.equal(linePath([5], 100, 40), "M0,0 L100,0");
  });

  it("is labelled as made up and never states the fee split", () => {
    const source = [
      readFileSync("components/marketing/home/EarningsDashboardDemo.tsx", "utf8"),
      readFileSync("lib/marketing/sample-earnings.ts", "utf8"),
    ].join("\n");
    assert.match(source, /made-up numbers/i);
    assert.match(source, /not a promise/i);
    assert.match(source, /payouts are not open yet/i);
    assert.doesNotMatch(source, /75\s?%|25\s?%|75\/25|guaranteed/i);
  });
});
