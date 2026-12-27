import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { activeVaultSection, vaultSections } from "../nav";

const labels = (options: Parameters<typeof vaultSections>[0]) => vaultSections(options).map((s) => s.label);

describe("vault sections", () => {
  it("shows the four sections, hiding the two that need their tables", () => {
    assert.deepEqual(labels({ showPrep: true, showQuestions: true }), ["Discover", "My preparation", "Questions", "Contribute"]);
    assert.deepEqual(labels({}), ["Discover", "Contribute"]);
  });

  it("files every page under one section", () => {
    const at = (path: string) => activeVaultSection(`/interview-vault${path}`);
    assert.deepEqual(["", "/abc", "/company/acme", "/sellers/x", "/reference/y"].map(at), Array(5).fill("discover"));
    assert.deepEqual(["/preparation", "/saved", "/mock/abc"].map(at), Array(3).fill("preparation"));
    assert.equal(at("/questions/for-job"), "questions");
    assert.deepEqual(["/sell", "/dashboard"].map(at), Array(2).fill("contribute"));
  });
});
