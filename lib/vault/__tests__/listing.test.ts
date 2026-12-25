import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { renderToStaticMarkup } from "react-dom/server";

import { buyerKeepsAccess, editRefusal, listingState, rulesStatus, settlesPayments } from "../listing";

// The components are compiled with the classic JSX runtime under tsx.
(globalThis as { React?: typeof React }).React = React;

const WENT_LIVE = "2026-12-01T00:00:00Z";
const live = { status: "published", published_at: WENT_LIVE, price_inr: 199 };
const hidden = { status: "archived", published_at: WENT_LIVE, price_inr: 199 };
const draft = { status: "draft", published_at: null, price_inr: 199 };
const deleted = { status: "archived", published_at: null, price_inr: 199 };

describe("listingState", () => {
  it("tells a hidden guide from a deleted draft", () => {
    assert.deepEqual([live, hidden, draft, deleted].map(listingState), ["live", "hidden", "draft", "deleted"]);
  });
});

describe("buyer access after hiding", () => {
  it("is kept by a buyer who paid", () => {
    assert.equal(buyerKeepsAccess(hidden, "verified"), true);
  });

  it("is not given to anyone else", () => {
    assert.equal(buyerKeepsAccess(hidden, "pending"), false);
    assert.equal(buyerKeepsAccess(hidden, null), false);
    assert.equal(buyerKeepsAccess(deleted, "verified"), false);
  });

  it("still settles a payment started before the guide was hidden", () => {
    assert.equal(settlesPayments(live), true);
    assert.equal(settlesPayments(hidden), true);
    assert.equal(settlesPayments(draft), false);
    assert.equal(settlesPayments(deleted), false);
  });
});

describe("editRefusal", () => {
  it("holds the price of a guide that has been on sale", () => {
    assert.match(editRefusal(live, { price_inr: 299 }) ?? "", /price/i);
    assert.match(editRefusal(hidden, { price_inr: 299 }) ?? "", /price/i);
    assert.equal(editRefusal(live, { price_inr: 199 }), null);
    assert.equal(editRefusal(draft, { price_inr: 299 }), null);
  });

  it("does not turn a published guide back into a draft", () => {
    assert.match(editRefusal(live, { status: "draft" }) ?? "", /hide/i);
    assert.equal(editRefusal(live, { status: "archived" }), null);
  });

  it("does not bring back a deleted draft", () => {
    assert.ok(editRefusal(deleted, { company: "Acme" }));
  });
});

describe("rulesStatus", () => {
  it("holds edits to a hidden guide to the live rules, since buyers still read it", () => {
    assert.equal(rulesStatus(hidden, undefined), "published");
    assert.equal(rulesStatus(hidden, "published"), "archived");
    assert.equal(rulesStatus(draft, undefined), "draft");
  });
});

describe("dashboard rows for published guides", () => {
  async function render() {
    const { default: VaultDashboard } = await import("../../../components/vault/VaultDashboard");
    const guide = (id: string, isLive: boolean) => ({
      id,
      company: id,
      role: "Engineer",
      view_count: 0,
      sales_count: 0,
      earnings_inr: 0,
      published_at: WENT_LIVE,
      live: isLive,
      hidden: !isLive,
      stale: false,
    });
    return renderToStaticMarkup(
      createElement(VaultDashboard, {
        dashboard: {
          experiences: [guide("onsale", true), guide("offsale", false)],
          total_earnings_inr: 0,
          platform_fee_inr: 0,
          net_earnings_inr: 0,
          total_views: 0,
          total_sales: 0,
          sales_by_day: [],
          fee_policy_note: "",
          fee_rate_percent_label: "20%",
        },
        earnings: null,
        payoutsOpen: false,
        payoutForm: null,
        sellerPage: null,
      } as never),
    );
  }

  it("offers edit on both and hide only on the one on sale", async () => {
    const html = await render();
    assert.ok(html.includes('href="/interview-vault/sell?id=onsale"'));
    assert.ok(html.includes('href="/interview-vault/sell?id=offsale"'));
    assert.ok(html.includes('aria-label="Hide onsale from sale"'));
    assert.ok(!html.includes('aria-label="Hide offsale from sale"'));
    assert.ok(html.includes("Hidden"));
  });
});

describe("editing a published guide", () => {
  async function render(listing: "live" | "hidden") {
    const { default: VaultSellForm } = await import("../../../components/vault/VaultSellForm");
    const form = createElement(VaultSellForm, {
      initialDraft: { id: "g1", company: "Acme", role: "Engineer", skills: [], draft_step: 5, price_inr: 199 },
      listing,
      studio: { ready: true, guideType: "full_guide", summary: "", proven: false, proofread: false, payoutsOpen: false },
      facts: { ready: false },
    } as never);
    return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: {} as never }, form));
  }

  it("saves on a button, not as you type", async () => {
    const html = await render("live");
    assert.ok(html.includes("Save changes"));
    assert.ok(!html.includes("auto-save"));
    assert.ok(!html.includes("Publish to marketplace"));
  });

  it("lets a hidden guide go back on sale", async () => {
    const html = await render("hidden");
    assert.ok(html.includes("Save changes"));
    assert.ok(html.includes("Put back on sale"));
  });
});
