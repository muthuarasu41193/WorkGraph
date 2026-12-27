import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { REFERENCE_GUIDES, REFERENCE_NOTICE, getReferenceGuide } from "../reference-guides";

const REAL_EMPLOYERS = /\b(amazon|google|meta|apple|microsoft|netflix|uber|stripe|flipkart|infosys|tcs|wipro)\b/i;

describe("reference guides", () => {
  it("says plainly that they are examples, not real interviews", () => {
    assert.match(REFERENCE_NOTICE, /reference only/i);
    assert.match(REFERENCE_NOTICE, /not a real/i);
  });

  it("has five guides with unique addresses", () => {
    assert.equal(REFERENCE_GUIDES.length, 5);
    assert.equal(new Set(REFERENCE_GUIDES.map((g) => g.slug)).size, 5);
  });

  it("names only fictional employers", () => {
    for (const guide of REFERENCE_GUIDES) {
      assert.match(guide.employer, /^Fictional /, guide.slug);
      assert.doesNotMatch(JSON.stringify(guide), REAL_EMPLOYERS, guide.slug);
    }
  });

  it("gives every guide enough to learn from", () => {
    for (const guide of REFERENCE_GUIDES) {
      assert.ok(guide.rounds.length >= 3, guide.slug);
      assert.ok(guide.rounds.every((round) => (round.questions?.length ?? 0) >= 2), guide.slug);
      assert.ok(guide.prepare.length >= 3 && guide.tip.length > 0, guide.slug);
    }
  });

  it("uses the guide format, with no written answers", () => {
    for (const guide of REFERENCE_GUIDES) {
      for (const question of guide.rounds.flatMap((round) => round.questions ?? [])) {
        assert.deepEqual(Object.keys(question).sort(), ["category", "id", "question"], guide.slug);
      }
    }
  });

  it("finds a guide by address, or nothing", () => {
    assert.equal(getReferenceGuide(REFERENCE_GUIDES[0]!.slug), REFERENCE_GUIDES[0]);
    assert.equal(getReferenceGuide("nope"), null);
  });
});
