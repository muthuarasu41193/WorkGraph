import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildAutoPreview, buildFullContent, mapVaultExperienceRow } from "../../vault";
import { checkGuidePrice, isProvenSeller, priceBandFor } from "../price-bands";
import {
  buildFreePreview,
  normalizeRounds,
  roundOpening,
  summaryProblem,
  templateProblem,
} from "../studio";

const NEW_SELLER = false;

describe("price bands", () => {
  it("accepts both edges of each band and rejects one rupee outside", () => {
    for (const [type, min, max] of [
      ["single_round", 99, 199],
      ["full_guide", 199, 999],
    ] as const) {
      assert.equal(checkGuidePrice(min, type, NEW_SELLER), null);
      assert.equal(checkGuidePrice(max, type, NEW_SELLER), null);
      assert.match(checkGuidePrice(min - 1, type, NEW_SELLER)!, /between/);
      assert.match(checkGuidePrice(max + 1, type, NEW_SELLER)!, /between/);
    }
  });

  it("rejects free, negative, fractional and non-number prices", () => {
    for (const price of [0, -499, 499.5, Number.NaN, Number.POSITIVE_INFINITY, "499", null, undefined]) {
      assert.ok(checkGuidePrice(price, "full_guide", NEW_SELLER), String(price));
    }
  });

  it("raises only the full guide cap for a proven seller", () => {
    assert.equal(priceBandFor("full_guide", true).max, 1999);
    assert.equal(priceBandFor("single_round", true).max, 199);
    assert.equal(checkGuidePrice(1999, "full_guide", true), null);
    assert.ok(checkGuidePrice(2000, "full_guide", true));
  });

  it("calls a seller proven at 10 buyers and 5 ratings averaging 4.5", () => {
    assert.equal(isProvenSeller({ verifiedSales: 10, ratings: 5, rating: 4.5 }), true);
    assert.equal(isProvenSeller({ verifiedSales: 9, ratings: 9, rating: 5 }), false);
    assert.equal(isProvenSeller({ verifiedSales: 50, ratings: 4, rating: 5 }), false);
    assert.equal(isProvenSeller({ verifiedSales: 50, ratings: 9, rating: 4.49 }), false);
    assert.equal(isProvenSeller({ verifiedSales: 50, ratings: 0, rating: null }), false);
  });
});

const round = (name: string, asked: string) => ({ name, description: "", asked });
const SUMMARY =
  "Three rounds for a site electrician role over two weeks, with what each panel asked and how I prepared.";

describe("guide template", () => {
  const base = { company: "Acme", role: "Electrician", summary: SUMMARY };

  it("needs one round for a single round note and two or more for a full guide", () => {
    const one = [round("Practical", "Wire a changeover switch")];
    const two = [...one, round("Panel", "Why this site?")];
    assert.equal(templateProblem({ ...base, guideType: "single_round", rounds: one }), null);
    assert.equal(templateProblem({ ...base, guideType: "full_guide", rounds: two }), null);
    assert.match(templateProblem({ ...base, guideType: "single_round", rounds: two })!, /one round/);
    assert.match(templateProblem({ ...base, guideType: "full_guide", rounds: one })!, /two/);
  });

  it("needs company, role, a free summary and something written in each round", () => {
    const rounds = [round("A", "x"), round("B", "y")];
    const good = { ...base, guideType: "full_guide" as const, rounds };
    assert.match(templateProblem({ ...good, company: " " })!, /Company/);
    assert.match(templateProblem({ ...good, role: "" })!, /role/);
    assert.match(templateProblem({ ...good, summary: "too short" })!, /summary/i);
    assert.match(templateProblem({ ...good, rounds: [rounds[0]!, round("B", "  ")] })!, /Round 2/);
    assert.match(templateProblem({ ...good, rounds: [rounds[0]!, round("", "y")] })!, /Round 2/);
  });

  it("refuses contact details, links and long text in the free summary", () => {
    for (const extra of [" mail me@example.com", " see https://example.com/x", " call +91 98765 43210"]) {
      assert.ok(summaryProblem(SUMMARY + extra), extra);
    }
    assert.ok(summaryProblem("a".repeat(601)));
    assert.equal(summaryProblem(SUMMARY), null);
  });

  it("survives whatever a seller wrote straight to the database", () => {
    const row = mapVaultExperienceRow({
      rounds_data: [null, "junk", { name: { toString: 1, valueOf: 1 }, asked: 5 }],
    });
    assert.equal(row.rounds_data.length, 1);
    assert.equal(row.rounds_data[0]!.name, "");
    assert.doesNotThrow(() => buildFullContent(row));
  });

  it("keeps contact details out of the free opening and answers out of the automatic preview", () => {
    const opening = roundOpening({ name: "A", description: `Call 98765 43210 first. ${"Then we talked. ".repeat(30)}` });
    assert.ok(!opening.includes("98765"));
    const preview = buildAutoPreview({
      rounds_data: [{ name: "R", description: "", answered: "SECRET".repeat(100), mistakes: "OOPS".repeat(100) }],
      questions_html: "",
      tips_html: "",
    });
    assert.ok(!/SECRET|OOPS/.test(preview));
  });

  it("keeps only known round fields and drops junk", () => {
    const rounds = normalizeRounds([
      { name: "R", description: 5, asked: "q", answered: "a", mistakes: "m", when: "week 1", extra: "no" },
      "junk",
      null,
    ]);
    assert.deepEqual(rounds, [
      { name: "R", description: "", duration: "", when: "week 1", asked: "q", answered: "a", mistakes: "m" },
    ]);
    assert.deepEqual(normalizeRounds("nope"), []);
    assert.equal(normalizeRounds(Array.from({ length: 50 }, () => ({ name: "x" }))).length, 20);
  });
});

describe("free preview", () => {
  it("shows the summary and only the start of round one", () => {
    const asked = "They asked me to isolate a faulty motor starter and explain every step. ".repeat(20);
    const preview = buildFreePreview(SUMMARY, [
      { name: "Practical", description: "", asked, answered: "SECRET-ANSWER", mistakes: "SECRET-MISTAKE" },
      round("Panel", "SECOND-ROUND"),
    ]);
    assert.equal(preview.summary, SUMMARY);
    assert.ok(preview.opening.length > 0 && preview.opening.length <= 301);
    assert.ok(!/SECRET|SECOND-ROUND/.test(preview.opening));
  });

  it("never gives away a short round in full, and copes with editor HTML", () => {
    const opening = roundOpening({ name: "A", description: "<p>Short <strong>round</strong> text here</p>" });
    assert.ok(opening.length < "Short round text here".length);
    assert.ok(!opening.includes("<"));
    assert.equal(roundOpening(undefined), "");
  });

  it("removes contact details a seller wrote straight to the database", () => {
    const preview = buildFreePreview("Message me at seller@example.com today", []);
    assert.ok(!preview.summary.includes("seller@example.com"));
  });
});

describe("full content", () => {
  it("shows the template fields and keeps markup in plain fields inert", () => {
    const html = buildFullContent({
      rounds_data: [
        {
          name: "Practical",
          description: "<p>From the editor</p>",
          when: "Week 1",
          asked: "<img src=x onerror=alert(1)>",
          answered: "line one\nline two",
          mistakes: "Rushed",
        },
      ],
      questions_html: "",
      tips_html: "",
    });
    for (const label of ["When", "What was asked", "How I answered", "Mistakes"]) assert.ok(html.includes(label), label);
    assert.ok(html.includes("<p>From the editor</p>"));
    assert.ok(!html.includes("<img"));
    assert.ok(html.includes("line one<br>line two"));
  });
});
