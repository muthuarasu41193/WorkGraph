import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const css = readFileSync(
  new URL("../../components/dashboard/layout/dashboard-layout.css", import.meta.url),
  "utf8",
);

describe("signed-in page scrolling", () => {
  // AppShell scrolls the window. A fixed-height, overflow-hidden wrapper inside it
  // cuts off everything past the first screen (the generated cover letter, for one).
  it("does not fix the height of .wg-dash-root or hide its overflow", () => {
    const rule = /^\.wg-dash-root\s*\{([^}]*)\}/m.exec(css);
    assert.ok(rule, "the .wg-dash-root rule exists");
    assert.doesNotMatch(rule[1], /(^|[\s;])(min-|max-)?height\s*:/);
    assert.doesNotMatch(rule[1], /overflow(-y)?\s*:/);
  });
});
