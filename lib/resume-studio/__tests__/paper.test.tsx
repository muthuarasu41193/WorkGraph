import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ResumePaper } from "../../../components/resume-studio/ResumePaper.tsx";
import { emptyResumeDocument, type ResumeDocument, type TemplateId } from "../schema.ts";

function fixture(): ResumeDocument {
  const doc = emptyResumeDocument();
  doc.header = {
    name: "Zoe Carter",
    headline: "Finance Manager",
    email: "zoe@example.com",
    phone: "+91 98765 43210",
    location: "Pune",
    links: [{ label: "LinkedIn", url: "https://linkedin.com/in/zoe" }],
  };
  doc.sections = [
    { id: "s0", type: "summary", title: "Summary", hidden: false, items: [
      { id: "i0", heading: "", subheading: "", start: "", end: "", current: false, bullets: [{ id: "b0", text: "Ten years in finance." }], tags: [] },
    ] },
    { id: "s1", type: "experience", title: "Experience", hidden: false, items: [
      { id: "i1", heading: "Finance Manager", subheading: "Northwind", start: "2021-01", end: "", current: true,
        bullets: [{ id: "b1", text: "First bullet" }, { id: "b2", text: "Second bullet" }], tags: [] },
    ] },
    { id: "s2", type: "skills", title: "Skills", hidden: false, items: [
      { id: "i2", heading: "", subheading: "", start: "", end: "", current: false, bullets: [], tags: ["Excel", "SQL"] },
    ] },
    { id: "s3", type: "education", title: "Education", hidden: true, items: [
      { id: "i3", heading: "Hidden Degree", subheading: "", start: "", end: "", current: false, bullets: [], tags: [] },
    ] },
    { id: "s4", type: "custom", title: "Awards", hidden: false, items: [] },
  ];
  return doc;
}

// Tests sit outside tsconfig's include, so JSX is avoided here and the component is built with createElement.
const render = (doc: ResumeDocument, templateId: TemplateId = "plain") =>
  renderToStaticMarkup(createElement(ResumePaper, { doc, templateId }));

describe("ResumePaper content", () => {
  it("puts the name first, then headline and contact details", () => {
    const html = render(fixture());
    assert.match(html, /<h1[^>]*>Zoe Carter<\/h1>/);
    const order = ["Zoe Carter", "Finance Manager", "zoe@example.com", "Pune", "linkedin.com/in/zoe"].map((t) => html.indexOf(t));
    assert.ok(order.every((n) => n >= 0), "every header field is present");
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
  });

  it("renders sections in order with h2 titles, skipping hidden and empty ones", () => {
    const html = render(fixture());
    const titles = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    assert.deepEqual(titles, ["Summary", "Experience", "Skills"]);
    assert.ok(!html.includes("Hidden Degree"));
  });

  it("renders bullets as a list in order and a current role as start to Present", () => {
    const html = render(fixture());
    assert.match(html, /<ul[^>]*>\s*<li[^>]*>First bullet<\/li>\s*<li[^>]*>Second bullet<\/li>\s*<\/ul>/);
    assert.ok(html.includes("Jan 2021 – Present"));
  });

  it("joins skills with commas", () => {
    assert.ok(render(fixture()).includes("Excel, SQL"));
  });

  it("escapes text instead of passing markup through", () => {
    const doc = fixture();
    doc.sections[1].items[0].bullets[0].text = "<script>alert(1)</script>";
    const html = render(doc);
    assert.ok(!html.includes("<script"));
    assert.ok(html.includes("&lt;script&gt;"));
  });

  it("uses only plain text elements so a parser can read it", () => {
    const html = render(fixture());
    assert.ok(!/<(table|img|svg)\b/.test(html));
  });

  it("renders only safe link targets", () => {
    const doc = fixture();
    const html = render(doc);
    assert.ok(html.includes('href="https://linkedin.com/in/zoe"'));
    assert.ok(html.includes('href="mailto:zoe@example.com"'));
  });
});

describe("ResumePaper templates", () => {
  it("differ in the root class only, with the same text", () => {
    const strip = (html: string) => html.replace(/wg-resume--(plain|compact)/g, "wg-resume--X");
    const plain = render(fixture(), "plain");
    const compact = render(fixture(), "compact");
    assert.ok(plain.includes("wg-resume--plain"));
    assert.ok(compact.includes("wg-resume--compact"));
    assert.equal(strip(plain), strip(compact));
  });

  it("renders an empty document without throwing", () => {
    assert.doesNotThrow(() => render(emptyResumeDocument()));
  });
});
