import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { isBlankDraft, removeRoundAt, roundHasContent } from "../form-controls";

// The components are compiled with the classic JSX runtime under tsx.
(globalThis as { React?: typeof React }).React = React;

const round = (name: string, description = "") => ({ name, description, duration: "" });

describe("removeRoundAt", () => {
  it("renumbers default names so they match their position", () => {
    const rounds = [round("Round 1"), round("Round 2"), round("Panel"), round("Round 4")];
    assert.deepEqual(
      removeRoundAt(rounds, 0).map((r) => r.name),
      ["Round 1", "Panel", "Round 3"],
    );
  });

  it("leaves the original list alone", () => {
    const rounds = [round("Round 1"), round("Round 2")];
    removeRoundAt(rounds, 1);
    assert.equal(rounds.length, 2);
  });
});

describe("roundHasContent", () => {
  it("is false for an untouched round", () => {
    assert.equal(roundHasContent(round("Round 3")), false);
  });

  it("is true once anything was typed", () => {
    assert.equal(roundHasContent(round("Round 1", "Two interviewers")), true);
    assert.equal(roundHasContent(round("Panel")), true);
    assert.equal(roundHasContent({ ...round("Round 1"), mistakes: "Rushed" }), true);
  });
});

describe("isBlankDraft", () => {
  const blank = { texts: ["", "", "<p></p>"], rounds: [round("Round 1")] };

  it("is true when the seller has typed nothing", () => {
    assert.equal(isBlankDraft(blank), true);
  });

  it("is false once a field or a round is filled", () => {
    assert.equal(isBlankDraft({ ...blank, texts: ["Acme"] }), false);
    assert.equal(isBlankDraft({ ...blank, rounds: [round("Round 1", "Call")] }), false);
    assert.equal(isBlankDraft({ ...blank, rounds: [round("Round 1"), round("Round 2")] }), false);
  });
});

describe("RoundFields", () => {
  it("offers removal at the top of the round, not after its fields", async () => {
    const { RoundFields } = await import("../../../components/vault/guide-studio/RoundFields");
    const html = renderToStaticMarkup(
      createElement(RoundFields, {
        index: 0,
        round: round("Round 1"),
        proofread: false,
        showProblems: false,
        onChange: () => {},
        onRemove: () => {},
      }),
    );
    const remove = html.indexOf('aria-label="Remove round 1"');
    assert.ok(remove >= 0, "remove button is missing");
    assert.ok(remove < html.indexOf("<input"), "remove button sits below the fields");
  });
});

describe("VaultDashboard guide list", () => {
  const guide = (id: string, published: boolean) => ({
    id,
    company: id,
    role: "Engineer",
    view_count: 0,
    sales_count: 0,
    earnings_inr: 0,
    published_at: published ? "2026-12-01T00:00:00Z" : null,
    live: published,
    stale: false,
  });

  async function render() {
    const { default: VaultDashboard } = await import("../../../components/vault/VaultDashboard");
    return renderToStaticMarkup(
      createElement(VaultDashboard, {
        dashboard: {
          experiences: [guide("draft-1", false), guide("live-1", true)],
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

  it("lets a seller edit and delete a draft", async () => {
    const html = await render();
    assert.ok(html.includes('href="/interview-vault/sell?id=draft-1"'));
    assert.ok(html.includes('aria-label="Delete draft draft-1"'));
  });

  it("offers no delete on a published guide", async () => {
    assert.ok(!(await render()).includes('aria-label="Delete draft live-1"'));
  });

  it("starts a blank guide from the create button", async () => {
    assert.ok((await render()).includes('href="/interview-vault/sell?new=1"'));
  });
});

describe("guide page forms", () => {
  async function render() {
    const { default: VaultExperienceDetail } = await import("../../../components/vault/VaultExperienceDetail");
    const review = {
      id: "r1",
      user_id: "u1",
      rating: 3,
      comment: "Clear and useful",
      is_own: true,
      hidden: false,
      verified_purchaser: true,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    };
    return renderToStaticMarkup(
      createElement(VaultExperienceDetail, {
        experience: { id: "g1", company: "Acme", role: "Engineer", skills: [], price_inr: 199, status: "published" },
        preview: "",
        content: { rounds: [], questionsHtml: "", tipsHtml: "" },
        contents: { rounds: [], questionCount: 0, sections: [] },
        isOwner: false,
        initialReviews: [review],
        related: [],
        isLoggedIn: true,
        evidenceLabels: [],
        freshness: { stale: false },
        canReview: true,
        canRequestRefund: false,
        refundWindowDays: 7,
      } as never),
    );
  }

  it("fills the review form with the buyer's own review", async () => {
    const html = await render();
    assert.match(html, /<textarea[^>]*>Clear and useful<\/textarea>/);
    assert.ok(!html.includes("Load my review to edit"));
  });

  it("shows the report form once", async () => {
    const html = await render();
    assert.equal(html.split('id="report-guide-heading"').length - 1, 1);
  });
});
