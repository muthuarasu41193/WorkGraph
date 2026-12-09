import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ResumeEditor } from "../../../components/resume-studio/ResumeEditor.tsx";
import { emptyResumeDocument } from "../schema.ts";
import type { StoredResumeDocument } from "../store.ts";

function stored(): StoredResumeDocument {
  const content = emptyResumeDocument();
  content.header.name = "Zoe Carter";
  content.sections = [
    { id: "s1", type: "experience", title: "Experience", hidden: false, items: [
      { id: "i1", heading: "Finance Manager", subheading: "Northwind", start: "2021-01", end: "", current: true,
        bullets: [{ id: "b1", text: "Cut month-end close from 9 days to 4" }], tags: [] },
    ] },
    { id: "s2", type: "skills", title: "Skills", hidden: false, items: [
      { id: "i2", heading: "", subheading: "", start: "", end: "", current: false, bullets: [], tags: ["Excel"] },
    ] },
  ];
  return {
    id: "0b7e3f0e-1d8c-4a58-9a4d-5f7a1c2b3d4e",
    title: "Base resume",
    isBase: true,
    templateId: "plain",
    version: 1,
    updatedAt: "2026-12-06T10:00:00.000Z",
    targetJobTitle: null,
    targetCompany: null,
    content,
  };
}

describe("ResumeEditor first render", () => {
  const html = renderToStaticMarkup(createElement(ResumeEditor, { initial: stored() }));

  it("shows the saved status, the edit controls and the Save as PDF button", () => {
    assert.ok(html.includes("Saved"));
    assert.ok(html.includes("Save as PDF"));
    assert.ok(html.includes("Undo") && html.includes("Redo"));
    assert.ok(html.includes('aria-label="Move Experience down"'));
  });

  it("renders the resume text in both the form and the preview", () => {
    assert.ok(html.includes('value="Zoe Carter"'));
    assert.match(html, /<h1[^>]*>Zoe Carter<\/h1>/);
    assert.ok(html.includes("Cut month-end close from 9 days to 4"));
  });

  it("shows the file check and its estimate caveat", () => {
    assert.ok(html.includes("File check"));
    assert.ok(html.includes("An estimate of how well software can read this file, not a chance of being hired."));
    assert.match(html, /\d+ \/ 100/);
  });

  it("renders a Check tab button next to Edit and Preview", () => {
    assert.match(html, /role="tab"[^>]*>Check<\/button>/);
  });

  it("starts with nothing to undo or redo and no conflict message", () => {
    assert.ok(!html.includes("changed in another tab"));
    assert.equal((html.match(/disabled=""[^>]*>(?:<svg[^>]*>.*?<\/svg>)?\s*Undo/s) ?? []).length > 0, true);
  });
});
