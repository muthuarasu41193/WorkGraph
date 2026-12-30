import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_PERIOD_DAYS, dateBounds, listDates, parsePeriod } from "../period.ts";

// 30 Dec 2026, 02:00 in India.
const NOW = new Date("2026-12-29T20:30:00Z");

describe("parsePeriod", () => {
  it("defaults to the last 30 India days, with the 30 before for comparison", () => {
    const p = parsePeriod({}, NOW);
    assert.equal(p.key, "30d");
    assert.equal(p.days.length, 30);
    assert.equal(p.to, "2026-12-30");
    assert.equal(p.from, "2026-12-01");
    assert.equal(p.prevDays.length, 30);
    assert.equal(p.prevDays.at(-1), "2026-11-30");
  });

  it("knows today and yesterday", () => {
    assert.deepEqual(parsePeriod({ range: "today" }, NOW).days, ["2026-12-30"]);
    const y = parsePeriod({ range: "yesterday" }, NOW);
    assert.deepEqual(y.days, ["2026-12-29"]);
    assert.deepEqual(y.prevDays, ["2026-12-28"]);
  });

  it("takes chosen dates, swapped if backwards", () => {
    const p = parsePeriod({ from: "2026-12-10", to: "2026-12-05" }, NOW);
    assert.equal(p.key, "custom");
    assert.equal(p.from, "2026-12-05");
    assert.equal(p.to, "2026-12-10");
    assert.equal(p.days.length, 6);
  });

  it("never ends after today and never runs longer than the limit", () => {
    const p = parsePeriod({ from: "2020-01-01", to: "2099-01-01" }, NOW);
    assert.equal(p.to, "2026-12-30");
    assert.equal(p.days.length, MAX_PERIOD_DAYS);
  });

  it("ignores junk", () => {
    assert.equal(parsePeriod({ range: "soon", from: "31/12/2026" }, NOW).key, "30d");
    assert.equal(parsePeriod({ from: "2026-02-31" }, NOW).key, "30d");
  });
});

describe("dateBounds", () => {
  it("turns India days into UTC instants, end not included", () => {
    assert.deepEqual(dateBounds({ from: "2026-12-30", to: "2026-12-30" }), {
      gte: "2026-12-29T18:30:00.000Z",
      lt: "2026-12-30T18:30:00.000Z",
    });
  });

  it("leaves a missing side open", () => {
    assert.deepEqual(dateBounds({}), {});
    assert.deepEqual(dateBounds({ from: "bad" }), {});
  });
});

describe("listDates", () => {
  it("leaves a list unfiltered until dates are chosen", () => {
    assert.equal(listDates({}, NOW), null);
    assert.equal(listDates({ range: "soon" }, NOW), null);
  });

  it("takes a quick period, or open-ended dates of any length", () => {
    assert.deepEqual(listDates({ range: "today" }, NOW), { key: "today", from: "2026-12-30", to: "2026-12-30" });
    assert.deepEqual(listDates({ from: "2025-01-01" }, NOW), { key: "custom", from: "2025-01-01", to: "" });
    assert.deepEqual(listDates({ from: "2026-12-05", to: "2025-01-01" }, NOW), { key: "custom", from: "2025-01-01", to: "2026-12-05" });
  });
});
