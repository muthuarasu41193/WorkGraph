import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emptyResumeDocument } from "../../resume-studio/schema.ts";
import { buildEvidence, formatEvidenceForPrompt } from "../evidence.ts";
import { resumeFixture } from "./fixtures.ts";

describe("buildEvidence", () => {
  it("builds one line per bullet using the bullet id", () => {
    const lines = buildEvidence(resumeFixture());
    const sql = lines.find((line) => line.id === "b-sql");
    assert.equal(sql?.text, "Wrote SQL reports that cut monthly close time by 30%.");
    assert.ok(lines.some((line) => line.id === "b-lead"));
  });

  it("adds head and tags lines with the item id prefix", () => {
    const lines = buildEvidence(resumeFixture());
    assert.equal(lines.find((line) => line.id === "i-exp-1:head")?.text, "Data Analyst, Acme Retail");
    assert.equal(lines.find((line) => line.id === "i-skills:tags")?.text, "SQL, Excel");
  });

  it("skips hidden sections", () => {
    const ids = buildEvidence(resumeFixture()).map((line) => line.id);
    assert.equal(ids.includes("b-hidden"), false);
    assert.equal(ids.includes("i-hidden:head"), false);
  });

  it("skips empty text", () => {
    const doc = resumeFixture();
    doc.sections[0].items[0].bullets.push({ id: "b-empty", text: "   " });
    const ids = buildEvidence(doc).map((line) => line.id);
    assert.equal(ids.includes("b-empty"), false);
    assert.equal(ids.includes("i-skills:head"), false);
  });

  it("returns an empty list for an empty document", () => {
    assert.deepEqual(buildEvidence(emptyResumeDocument()), []);
  });

  it("formats lines as id: text for the prompt", () => {
    const block = formatEvidenceForPrompt([{ id: "b1", text: "Did a thing" }]);
    assert.equal(block, "b1: Did a thing");
  });
});
