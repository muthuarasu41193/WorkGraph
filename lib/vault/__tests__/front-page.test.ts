import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { renderToStaticMarkup } from "react-dom/server";

import { countActiveFilters, NO_GUIDE_FILTERS } from "@/components/vault/VaultGuideFilters";
import VaultFrontIntro from "@/components/vault/VaultFrontIntro";
import VaultMarketplace from "@/components/vault/VaultMarketplace";
import type { VaultExperienceListItem } from "@/lib/vault";
import { vaultEarningsTable } from "../earnings.ts";
import { PRICE_BANDS } from "../price-bands.ts";

const guide = {
  id: "g1",
  company: "Acme",
  role: "Backend engineer",
  level: null,
  interview_round: null,
  skills: [],
  difficulty: null,
  rounds: null,
  result: null,
  interview_date: null,
  published_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  content_confirmed_at: null,
  avg_rating: null,
  sales_count: 0,
  price_inr: 499,
  preview: "Three rounds.",
} as unknown as VaultExperienceListItem;

const intro = (feeRate = 0.25, studio = true) =>
  renderToStaticMarkup(createElement(VaultFrontIntro, { feeRate, studio }));
type MarketProps = Parameters<typeof VaultMarketplace>[0];
const market = (experiences: VaultExperienceListItem[], extra: Partial<MarketProps> = {}) => {
  const props: MarketProps = {
    experiences,
    total: experiences.length,
    page: 1,
    pageSize: 24,
    filters: {},
    facets: { total: experiences.length, interviewRounds: [], roundCounts: [] },
    ...extra,
  };
  return renderToStaticMarkup(
    createElement(AppRouterContext.Provider, { value: {} as never }, createElement(VaultMarketplace, props)),
  );
};

describe("vaultEarningsTable", () => {
  it("takes its prices from the price bands and splits each one at the fee rate", () => {
    const table = vaultEarningsTable(0.25);
    assert.equal(table.feePercentLabel, "25%");
    assert.deepEqual(
      table.types.map((t) => t.type),
      ["single_round", "full_guide"],
    );
    for (const { type, rows } of table.types) {
      const band = PRICE_BANDS[type];
      assert.deepEqual(
        rows.map((r) => r.priceInr),
        [band.min, band.suggested, band.max],
      );
      for (const row of rows) {
        assert.equal(row.shareInr + row.keepInr, row.priceInr);
        assert.equal(row.shareInr, Math.round(row.priceInr * 25) / 100);
      }
    }
  });

  it("follows a different fee rate", () => {
    const table = vaultEarningsTable(0.1);
    assert.equal(table.feePercentLabel, "10%");
    assert.equal(table.types[1].rows[1].keepInr, PRICE_BANDS.full_guide.suggested * 0.9);
  });
});

describe("VaultFrontIntro", () => {
  it("offers reading and selling and shows what a seller keeps", () => {
    const html = intro();
    assert.match(html, /Read guides/);
    assert.match(html, /href="\/interview-vault\/sell"[^>]*>Sell your interview/);
    assert.match(html, /What you keep/);
    assert.match(html, /₹374\.25/);
    assert.match(html, /How selling works/);
    assert.match(html, /Before you start/);
  });

  it("says payouts are not open and the fee may change beside the figures", () => {
    const html = intro();
    assert.match(html, /Payouts are not open yet/);
    assert.match(html, /25%/);
    assert.match(html, /may change before payouts open/);
    assert.doesNotMatch(html, /passive|guaranteed/i);
  });
});

describe("VaultFrontIntro before the guide studio SQL", () => {
  it("shows only full guide prices, with no single round note or higher ceiling", () => {
    const html = intro(0.25, false);
    assert.match(html, /Full company and role guide/);
    assert.doesNotMatch(html, /Single round note|1,999/);
  });

  it("says payouts are closed in the earning step and that refunds come out", () => {
    const html = intro();
    assert.match(html, /Earn on each sale.{0,200}Payouts are not open yet/);
    assert.match(html, /approved refund/);
  });
});

describe("countActiveFilters", () => {
  it("counts filters but not the sort order", () => {
    assert.equal(countActiveFilters(NO_GUIDE_FILTERS), 0);
    assert.equal(countActiveFilters({ ...NO_GUIDE_FILTERS, sort: "freshness" }), 0);
    assert.equal(countActiveFilters({ ...NO_GUIDE_FILTERS, company: "Acme", result: "offer" }), 2);
  });
});

describe("VaultMarketplace", () => {
  it("hides search and filters and invites the first sellers when there are no guides", () => {
    const html = market([]);
    assert.doesNotMatch(html, /Search guides|More filters/);
    assert.match(html, /No guides have been published yet/);
    assert.match(html, /href="\/interview-vault\/sell"/);
    assert.match(html, /Reference guides/);
  });

  it("shows search first and keeps the other filters closed", () => {
    const html = market([guide]);
    assert.match(html, /Search guides/);
    assert.match(html, /More filters/);
    assert.doesNotMatch(html, /filter-company/);
    assert.match(html, /Acme/);
    assert.doesNotMatch(html, /No guides have been published yet/);
  });

  it("offers the next page only when there is one", () => {
    assert.match(market([guide], { total: 30 }), /href="\/interview-vault\?page=2#guides"/);
    assert.doesNotMatch(market([guide]), /aria-label="Pages"/);
  });

  it("keeps the search box when nothing matches a filter", () => {
    const html = market([], { filters: { price: "free" }, facets: { total: 3, interviewRounds: [], roundCounts: [] } });
    assert.match(html, /Search guides/);
    assert.match(html, /More filters \(1\)/);
    assert.match(html, /No guides match/);
  });

  it("does not claim the Vault is empty when guides failed to load", () => {
    const html = market([], { loadError: "Could not load guides." });
    assert.match(html, /Could not load guides\./);
    assert.doesNotMatch(html, /No guides have been published yet|Search guides/);
  });
});
