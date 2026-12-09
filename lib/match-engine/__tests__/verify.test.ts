import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { scoreMatch } from "../score.ts";
import { extractResponseSchema, rateResponseSchema } from "../schemas.ts";
import { verifyItems, verifyRatings } from "../verify.ts";
import { MAX_CITATIONS, MAX_ITEM_TEXT, type Evidence, type ExtractedItem } from "../types.ts";

const EVIDENCE: Evidence[] = [
  { id: "b-sql", text: "Wrote SQL reports." },
  { id: "b-lead", text: "Led a weekly review." },
  { id: "b-3", text: "three" },
  { id: "b-4", text: "four" },
  { id: "b-5", text: "five" },
];

const ITEMS: ExtractedItem[] = [
  { id: "i1", group: "skill", importance: "must", text: "SQL", keywords: ["sql"] },
  { id: "i2", group: "requirement", importance: "important", text: "Stakeholder communication", keywords: [] },
];

describe("verifyRatings", () => {
  it("turns an invented citation into missing, and the score is 0", () => {
    const result = verifyRatings(
      { ratings: [{ itemId: "i1", level: "shown_with_result", evidence: ["does-not-exist"] }] },
      ITEMS.slice(0, 1),
      EVIDENCE,
    );
    assert.equal(result.ratings[0].level, "missing");
    assert.deepEqual(result.ratings[0].evidence, []);
    assert.equal(result.downgraded, 1);
    assert.equal(scoreMatch(ITEMS.slice(0, 1), result.ratings)?.score, 0);
  });

  it("turns any level above missing with no citation into missing", () => {
    for (const level of ["shown_with_result", "shown", "partly", "mentioned"] as const) {
      const result = verifyRatings({ ratings: [{ itemId: "i1", level, evidence: [] }] }, ITEMS, EVIDENCE);
      assert.equal(result.ratings[0].level, "missing", level);
    }
  });

  it("keeps the valid citations and the level when one citation is invented", () => {
    const result = verifyRatings(
      { ratings: [{ itemId: "i1", level: "shown", evidence: ["invented", "b-sql"] }] },
      ITEMS,
      EVIDENCE,
    );
    assert.equal(result.ratings[0].level, "shown");
    assert.deepEqual(result.ratings[0].evidence, ["b-sql"]);
    assert.equal(result.downgraded, 0);
  });

  it("keeps at most MAX_CITATIONS distinct citations", () => {
    const result = verifyRatings(
      { ratings: [{ itemId: "i1", level: "shown", evidence: ["b-sql", "b-sql", "b-lead", "b-3", "b-4"] }] },
      ITEMS,
      EVIDENCE,
    );
    assert.deepEqual(result.ratings[0].evidence, ["b-sql", "b-lead", "b-3"]);
    assert.equal(result.ratings[0].evidence.length, MAX_CITATIONS);
  });

  it("drops ratings for unknown item ids and counts them", () => {
    const result = verifyRatings(
      { ratings: [{ itemId: "ghost", level: "shown", evidence: ["b-sql"] }] },
      ITEMS,
      EVIDENCE,
    );
    assert.deepEqual(result.ratings, []);
    assert.equal(result.dropped, 1);
  });

  it("keeps the first rating when an item id is repeated", () => {
    const result = verifyRatings(
      {
        ratings: [
          { itemId: "i1", level: "partly", evidence: ["b-sql"] },
          { itemId: "i1", level: "shown_with_result", evidence: ["b-sql"] },
        ],
      },
      ITEMS,
      EVIDENCE,
    );
    assert.equal(result.ratings.length, 1);
    assert.equal(result.ratings[0].level, "partly");
    assert.equal(result.dropped, 1);
  });

  it("leaves a missing rating with no citations alone", () => {
    const result = verifyRatings({ ratings: [{ itemId: "i2", level: "missing", evidence: [] }] }, ITEMS, EVIDENCE);
    assert.equal(result.ratings[0].level, "missing");
    assert.equal(result.downgraded, 0);
  });
});

describe("model response schemas", () => {
  it("rejects a rate response that carries a score key", () => {
    assert.equal(rateResponseSchema.safeParse({ ratings: [], score: 100 }).success, false);
    assert.equal(
      rateResponseSchema.safeParse({ ratings: [{ itemId: "i1", level: "shown", evidence: ["b-sql"], score: 100 }] })
        .success,
      false,
    );
  });

  it("rejects an extract response that carries a score key", () => {
    assert.equal(extractResponseSchema.safeParse({ isJobPosting: true, items: [], score: 100 }).success, false);
  });

  it("rejects an unknown level", () => {
    const parsed = rateResponseSchema.safeParse({
      ratings: [{ itemId: "i1", level: "excellent", evidence: ["b-sql"] }],
    });
    assert.equal(parsed.success, false);
  });

  it("rejects item text longer than the cap", () => {
    const parsed = extractResponseSchema.safeParse({
      isJobPosting: true,
      items: [{ id: "i1", group: "skill", importance: "must", text: "x".repeat(MAX_ITEM_TEXT + 1), keywords: [] }],
    });
    assert.equal(parsed.success, false);
  });

  it("accepts a well-formed extract response", () => {
    const parsed = extractResponseSchema.safeParse({ isJobPosting: true, items: ITEMS });
    assert.equal(parsed.success, true);
  });
});

describe("verifyItems", () => {
  it("drops duplicate ids and blank text", () => {
    const items = verifyItems([
      ITEMS[0],
      { ...ITEMS[1], id: "i1" },
      { ...ITEMS[1], id: "i3", text: "   " },
      { ...ITEMS[1], id: "i4" },
    ]);
    assert.deepEqual(
      items.map((entry) => entry.id),
      ["i1", "i4"],
    );
  });
});
