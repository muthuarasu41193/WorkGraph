import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { normalisePosting, requirementHash, resumeHash } from "../hash.ts";
import { POSTING, resumeFixture } from "./fixtures.ts";

describe("requirementHash", () => {
  it("hashes the same posting the same with different spacing, case and line endings", () => {
    const variant = POSTING.toUpperCase().replace(/\n/g, "\r\n").replace(/ /g, "  ") + "\n\n";
    assert.equal(requirementHash(variant), requirementHash(POSTING));
  });

  it("hashes different postings differently", () => {
    assert.notEqual(requirementHash(POSTING), requirementHash(`${POSTING} Also: Python.`));
  });

  it("returns a sha256 hex string", () => {
    assert.match(requirementHash(POSTING), /^[0-9a-f]{64}$/);
  });

  it("strips NUL characters and clips very long text", () => {
    assert.equal(normalisePosting("a\u0000b"), "a b");
    assert.ok(normalisePosting("x".repeat(20000)).length <= 8000);
  });
});

describe("resumeHash", () => {
  it("ignores header changes", () => {
    const changed = resumeFixture();
    changed.header.phone = "555-9999";
    changed.header.name = "Someone Else";
    assert.equal(resumeHash(changed), resumeHash(resumeFixture()));
  });

  it("changes when a visible bullet changes", () => {
    const changed = resumeFixture();
    changed.sections[0].items[0].bullets[0].text = "Wrote Python reports.";
    assert.notEqual(resumeHash(changed), resumeHash(resumeFixture()));
  });

  it("ignores hidden sections", () => {
    const changed = resumeFixture();
    changed.sections[2].items[0].bullets[0].text = "Something else entirely.";
    assert.equal(resumeHash(changed), resumeHash(resumeFixture()));
  });
});
