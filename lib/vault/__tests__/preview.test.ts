import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildPreviewContent } from "../../vault";

/** The preview's own text, without the closing ellipsis. */
const shown = (html: string) => buildPreviewContent(html).replace(/…$/, "");

describe("free preview of a paid guide", () => {
  it("never shows a short guide whole", () => {
    const html = `<p>${"a".repeat(100)}</p>`;
    assert.equal(shown(html).length, 20);
  });

  it("shows a fifth of a medium guide", () => {
    assert.equal(shown(`<p>${"a".repeat(1000)}</p>`).length, 200);
  });

  it("stops at 300 characters however long the guide is", () => {
    assert.equal(shown(`<p>${"a".repeat(20_000)}</p>`).length, 300);
  });

  it("is empty when there is too little to share", () => {
    assert.equal(buildPreviewContent("<p>abc</p>"), "");
  });
});
