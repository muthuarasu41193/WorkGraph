import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { buildFullContent } from "../../vault";
import { sanitizeGuideHtml } from "../safe-html";

describe("sanitizeGuideHtml", () => {
  it("removes scripts, event handlers and embedded content", () => {
    const dirty = [
      "<p onclick=\"steal()\">Hello</p>",
      "<script>steal()</script>",
      "<img src=x onerror=\"steal()\">",
      "<iframe src=\"https://evil.example\"></iframe>",
      "<svg onload=\"steal()\"></svg>",
      "<style>body{display:none}</style>",
      "<form action=\"https://evil.example\"><input name=password></form>",
    ].join("");
    assert.equal(sanitizeGuideHtml(dirty), "<p>Hello</p>");
  });

  it("keeps what the guide editor produces", () => {
    const clean =
      "<h2>Round</h2><h3>One</h3><p><strong>a</strong> <em>b</em> <u>c</u> <s>d</s> <code>e</code></p>" +
      "<ul><li><p>f</p></li></ul><ol start=\"3\"><li><p>g</p></li></ol>" +
      "<blockquote><p>h</p></blockquote><pre><code>i</code></pre><hr /><p>j<br />k</p>";
    assert.equal(sanitizeGuideHtml(clean), clean);
  });

  it("drops script addresses from links", () => {
    for (const href of ["javascript:steal()", "data:text/html,x", "//evil.example", "/settings"]) {
      assert.equal(sanitizeGuideHtml(`<a href="${href}">x</a>`), "<a>x</a>");
    }
  });

  it("opens an https link safely in a new tab", () => {
    assert.equal(
      sanitizeGuideHtml("<a href=\"https://example.com/a\" onmouseover=\"steal()\">x</a>"),
      "<a href=\"https://example.com/a\" target=\"_blank\" rel=\"noopener noreferrer nofollow ugc\">x</a>",
    );
  });

  it("keeps the words but not the address of a contact or payment link", () => {
    assert.equal(sanitizeGuideHtml("<a href=\"https://wa.me/911234567890\">message me</a>"), "<a>message me</a>");
  });
});

describe("guide content", () => {
  it("shows a round's name, length and description as text, never as markup", () => {
    const html = buildFullContent({
      rounds_data: [{ name: "<img src=x>", duration: "<b>1h</b>", description: "a < b & c" }],
      questions_html: "",
      tips_html: "",
    });
    assert.match(html, /<h3>&lt;img src=x&gt;<\/h3>/);
    assert.match(html, /Duration: &lt;b&gt;1h&lt;\/b&gt;/);
    assert.match(html, /<p>a &lt; b &amp; c<\/p>/);
  });

  it("is cleaned before the server sends it to a reader", () => {
    const read = (path: string) => readFileSync(join(import.meta.dirname, path), "utf8");
    assert.match(read("../guide-content.ts"), /full_content: unlocked \? sanitizeGuideHtml\(buildFullContent\(experience\)\) : ""/);
    assert.match(read("../../vault-server.ts"), /full_content: access\.full_content/);
  });
});
