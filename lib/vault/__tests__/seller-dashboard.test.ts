import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Sale } from "../payouts";
import { buildSellerDashboard, indiaDay, type DashboardGuide } from "../seller-dashboard";

/** 2026-12-31, 10:00 in India. */
const NOW = new Date("2026-12-31T04:30:00Z");
const GUIDES: DashboardGuide[] = [
  { id: "e1", title: "Acme, Analyst", live: true },
  { id: "e2", title: "Beta, Welder", live: false },
];

function sale(over: Partial<Sale> = {}): Sale {
  return {
    purchaseId: "p1",
    experienceId: "e1",
    guide: "Acme, Analyst",
    soldAt: "2026-12-31T03:00:00Z",
    priceInr: 400,
    feeInr: 100,
    keepInr: 300,
    state: "on_hold",
    readyOn: null,
    paidOn: null,
    refundedAfterPayment: false,
    owedBackInr: 0,
    ...over,
  };
}

const build = (sales: Sale[], views: Parameters<typeof buildSellerDashboard>[0]["views"] = []) =>
  buildSellerDashboard({ sales, guides: GUIDES, views, now: NOW });

describe("seller dashboard numbers", () => {
  it("takes the day from India time, not UTC", () => {
    // 20:00 UTC on the 30th is 01:30 on the 31st in India.
    assert.equal(indiaDay(new Date("2026-12-30T20:00:00Z")), "2026-12-31");
    assert.equal(build([sale({ soldAt: "2026-12-30T20:00:00Z" })]).today.unlocks, 1);
    assert.equal(build([sale({ soldAt: "2026-12-30T18:00:00Z" })]).today.unlocks, 0);
  });

  it("counts what the seller keeps and leaves refunded sales out", () => {
    const data = build([sale(), sale({ purchaseId: "p2", state: "refunded", keepInr: 0 })]);
    assert.equal(data.today.paise, 30_000);
    assert.equal(data.today.unlocks, 1);
    assert.equal(data.ranges["30d"].summary.paise, 30_000);
    assert.equal(data.latest.length, 1);
  });

  it("has one bar a day for 30 days, weeks for 90 days and months for a year", () => {
    const { ranges } = build([]);
    assert.equal(ranges["30d"].points.length, 30);
    assert.equal(ranges["90d"].points.length, 13);
    assert.equal(ranges["12m"].points.length, 12);
    assert.equal(ranges["30d"].points[29].label, "31 Dec");
    assert.equal(ranges["30d"].points[0].label, "2 Dec");
    assert.equal(ranges["12m"].points[0].label, "Jan");
    assert.equal(ranges["12m"].points[11].label, "Dec");
  });

  it("drops sales older than each range", () => {
    const { ranges } = build([
      sale({ purchaseId: "a", soldAt: "2026-12-02T06:00:00Z" }),
      sale({ purchaseId: "b", soldAt: "2026-12-01T06:00:00Z" }),
      sale({ purchaseId: "c", soldAt: "2026-10-03T06:00:00Z" }),
      sale({ purchaseId: "d", soldAt: "2026-10-02T06:00:00Z" }),
      sale({ purchaseId: "e", soldAt: "2025-12-31T06:00:00Z" }),
    ]);
    assert.equal(ranges["30d"].summary.unlocks, 1);
    assert.equal(ranges["90d"].summary.unlocks, 3);
    assert.equal(ranges["12m"].summary.unlocks, 4);
  });

  it("adds daily views to the same buckets", () => {
    const data = build([], [
      { experienceId: "e1", day: "2026-12-31", views: 5 },
      { experienceId: "e2", day: "2026-12-31", views: 2 },
      { experienceId: "e1", day: "2026-11-15", views: 9 },
    ]);
    assert.equal(data.today.views, 7);
    assert.equal(data.ranges["30d"].summary.views, 7);
    assert.equal(data.ranges["90d"].summary.views, 16);
    assert.equal(data.viewsKnown, true);
  });

  it("says views are unknown when they are not being counted yet", () => {
    const data = build([sale()], null);
    assert.equal(data.viewsKnown, false);
    assert.equal(data.today.views, 0);
  });

  it("ranks the best guides of the last 30 days and lists the newest sales first", () => {
    const data = build([
      sale({ purchaseId: "a", soldAt: "2026-12-10T06:00:00Z" }),
      sale({ purchaseId: "b", experienceId: "e2", guide: "Beta, Welder", keepInr: 900 }),
      sale({ purchaseId: "c", experienceId: "e2", soldAt: "2026-01-10T06:00:00Z", keepInr: 9000 }),
    ]);
    assert.deepEqual(
      data.topGuides.map((guide) => [guide.id, guide.paise, guide.unlocks, guide.live]),
      [
        ["e2", 90_000, 1, false],
        ["e1", 30_000, 1, true],
      ],
    );
    assert.deepEqual(data.latest.map((item) => item.id), ["b", "a", "c"]);
  });

  it("gives zeros, not gaps, to a seller with no sales", () => {
    const data = build([]);
    assert.deepEqual(data.today, { paise: 0, unlocks: 0, views: 0 });
    assert.deepEqual(data.topGuides, []);
    assert.deepEqual(data.latest, []);
  });
});
