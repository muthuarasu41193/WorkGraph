import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { FileCheckPanel } from "../../../components/resume-studio/FileCheckPanel.tsx";
import { checkResumeFile, type FileCheckResult } from "../../talent-intelligence/services/ats-analyzer.ts";
import { strongResume, weakResume } from "../../talent-intelligence/__tests__/helpers/resume-fixtures.ts";

const render = (result: FileCheckResult) => renderToStaticMarkup(createElement(FileCheckPanel, { result }));

describe("FileCheckPanel", () => {
  const strong = checkResumeFile(strongResume());
  const weak = checkResumeFile(weakResume());

  it("shows the total as points out of 100", () => {
    assert.ok(render(strong).includes("100 / 100"));
    assert.ok(render({ ...strong, score: 72 }).includes("72 / 100"));
  });

  it("lists all eight sections with their points and max", () => {
    const html = render(strong);
    assert.equal(strong.sections.length, 8);
    for (const entry of strong.sections) {
      assert.ok(html.includes(entry.label), entry.label);
      assert.ok(html.includes(`${entry.points} / ${entry.max}`), `${entry.label} points`);
    }
    assert.ok(html.includes("Contact details") && html.includes("15 / 15"));
  });

  it("shows each observation and recommendation", () => {
    const html = render(weak);
    for (const entry of weak.sections) {
      assert.ok(html.includes(entry.observation), entry.id);
      if (entry.recommendation) assert.ok(html.includes(entry.recommendation), entry.id);
    }
  });

  it("shows the estimate caveat", () => {
    assert.ok(render(weak).includes("An estimate of how well software can read this file, not a chance of being hired."));
  });

  it("marks a section with 0 points in words, not only colour", () => {
    assert.ok(weak.sections.some((entry) => entry.points === 0));
    assert.ok(render(weak).includes("Needs work"));
    assert.ok(!render(strong).includes("Needs work"));
  });

  it("is a labelled region", () => {
    const html = render(strong);
    assert.match(html, /<section[^>]*aria-labelledby="file-check-title"/);
    assert.match(html, /<h2[^>]*id="file-check-title"[^>]*>File check<\/h2>/);
  });
});
