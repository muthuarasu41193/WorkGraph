import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { labelFor, scoreMatch } from "../score.ts";
import type { ExtractedItem, Group, Importance, Level, VerifiedRating } from "../types.ts";

function item(id: string, group: Group, importance: Importance, text = `item ${id}`): ExtractedItem {
  return { id, group, importance, text, keywords: [] };
}

function rate(itemId: string, level: Level): VerifiedRating {
  return { itemId, level, evidence: level === "missing" ? [] : ["b1"] };
}

describe("scoreMatch", () => {
  it("scores 100 when every item is shown with a result", () => {
    const items = [item("a", "skill", "must"), item("b", "requirement", "nice")];
    const result = scoreMatch(items, [rate("a", "shown_with_result"), rate("b", "shown_with_result")]);
    assert.equal(result?.score, 100);
    assert.equal(result?.label, "Strong fit");
  });

  it("scores 0 when every item is missing", () => {
    const items = [item("a", "skill", "must"), item("b", "responsibility", "important")];
    const result = scoreMatch(items, [rate("a", "missing"), rate("b", "missing")]);
    assert.equal(result?.score, 0);
    assert.equal(result?.label, "Low fit");
  });

  it("weights importance: must counts twice, nice once", () => {
    const items = [item("a", "skill", "must"), item("b", "skill", "nice")];
    const result = scoreMatch(items, [rate("a", "shown_with_result"), rate("b", "missing")]);
    assert.equal(result?.score, Math.round((100 * 2) / 3));
  });

  it("removes an empty group and re-scales the rest", () => {
    const items = [item("a", "skill", "must"), item("b", "skill", "must")];
    const result = scoreMatch(items, [rate("a", "shown"), rate("b", "shown")]);
    assert.equal(result?.score, 75);
    assert.deepEqual(Object.keys(result?.groups ?? {}), ["skill"]);
  });

  it("re-scales across the groups that are present (empty requirements group)", () => {
    const items = [item("a", "skill", "must"), item("b", "responsibility", "must")];
    const result = scoreMatch(items, [rate("a", "shown_with_result"), rate("b", "missing")]);
    assert.equal(result?.score, Math.round((100 * 50) / 70));
    assert.equal(result?.groups.requirement, undefined);
    assert.equal(result?.groups.skill?.score, 100);
    assert.equal(result?.groups.responsibility?.score, 0);
  });

  it("applies the level values 1, 0.75, 0.5, 0.25 and 0", () => {
    const levels: Array<[Level, number]> = [
      ["shown_with_result", 100],
      ["shown", 75],
      ["partly", 50],
      ["mentioned", 25],
      ["missing", 0],
    ];
    for (const [level, expected] of levels) {
      const result = scoreMatch([item("a", "skill", "important")], [rate("a", level)]);
      assert.equal(result?.score, expected, level);
    }
  });

  it("returns null when there are no items", () => {
    assert.equal(scoreMatch([], []), null);
  });

  it("counts an item with no rating as missing and ignores ratings for unknown items", () => {
    const items = [item("a", "skill", "must"), item("b", "skill", "must")];
    const result = scoreMatch(items, [rate("a", "shown_with_result"), rate("ghost", "shown_with_result")]);
    assert.equal(result?.score, 50);
    assert.equal(result?.items.find((entry) => entry.id === "b")?.level, "missing");
    assert.equal(result?.items.length, 2);
  });

  it("counts items at partly or better as covered", () => {
    const items = ["a", "b", "c", "d"].map((id) => item(id, "skill", "important"));
    const result = scoreMatch(items, [
      rate("a", "shown_with_result"),
      rate("b", "partly"),
      rate("c", "mentioned"),
      rate("d", "missing"),
    ]);
    assert.equal(result?.covered, 2);
    assert.equal(result?.total, 4);
  });

  it("names the biggest gap: the most important uncovered item, first in order on a tie", () => {
    const items = [
      item("a", "skill", "nice", "nice gap"),
      item("b", "skill", "must", "first must gap"),
      item("c", "requirement", "must", "second must gap"),
    ];
    const result = scoreMatch(items, [rate("a", "missing"), rate("b", "missing"), rate("c", "missing")]);
    assert.equal(result?.biggestGap, "first must gap");
  });

  it("has no biggest gap when every item is covered", () => {
    const result = scoreMatch([item("a", "skill", "must")], [rate("a", "shown")]);
    assert.equal(result?.biggestGap, null);
  });

  it("is deterministic", () => {
    const items = [item("a", "skill", "must"), item("b", "requirement", "important")];
    const ratings = [rate("a", "partly"), rate("b", "shown")];
    assert.deepEqual(scoreMatch(items, ratings), scoreMatch(items, ratings));
  });
});

describe("labelFor", () => {
  it("uses the spec boundaries", () => {
    const cases: Array<[number, string]> = [
      [0, "Low fit"],
      [39, "Low fit"],
      [40, "Some fit"],
      [59, "Some fit"],
      [60, "Good fit"],
      [79, "Good fit"],
      [80, "Strong fit"],
      [100, "Strong fit"],
    ];
    for (const [score, label] of cases) assert.equal(labelFor(score), label, String(score));
  });
});
