import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import pdfParse from "pdf-parse/lib/pdf-parse.js";

import { ResumePaper } from "../../../components/resume-studio/ResumePaper.tsx";
import { normalizeResumeText } from "../../resume/pdf-parser.ts";
import { RESUME_TEMPLATES, emptyResumeDocument, type ResumeDocument, type TemplateId } from "../schema.ts";
import { findPrintBrowser, printHtmlToPdf } from "./helpers/print-to-pdf.ts";

const BULLETS_NORTHWIND = [
  "Cut month-end close from 9 days to 4",
  "Led a team of 6 analysts across 3 regions",
  "Saved 120 hours a quarter by automating 14 reports",
];
const BULLETS_CONTOSO = [
  "Raised forecast accuracy from 71% to 93%",
  "Reduced audit findings from 12 to 2 in one year",
  "Onboarded 5 new hires in 8 weeks",
];

function fixture(): ResumeDocument {
  const doc = emptyResumeDocument();
  doc.header = {
    name: "Zoë Carter",
    headline: "Finance Manager",
    email: "zoe@example.test",
    phone: "",
    location: "Pune",
    links: [],
  };
  const job = (id: string, heading: string, start: string, end: string, current: boolean, texts: string[]) => ({
    id,
    heading: "Finance Manager",
    subheading: heading,
    start,
    end,
    current,
    bullets: texts.map((text, index) => ({ id: `${id}-b${index}`, text })),
    tags: [],
  });
  doc.sections = [
    {
      id: "exp",
      type: "experience",
      title: "Experience",
      hidden: false,
      items: [
        job("j1", "Northwind Traders", "2021-01", "", true, BULLETS_NORTHWIND),
        job("j2", "Contoso Ltd", "2018-03", "2020-12", false, BULLETS_CONTOSO),
      ],
    },
    {
      id: "edu",
      type: "education",
      title: "Education",
      hidden: false,
      items: [{ id: "e1", heading: "B.Com", subheading: "Pune University", start: "", end: "2017", current: false, bullets: [], tags: [] }],
    },
    {
      id: "skills",
      type: "skills",
      title: "Skills",
      hidden: false,
      items: [{ id: "k1", heading: "", subheading: "", start: "", end: "", current: false, bullets: [], tags: ["Excel", "SQL", "Forecasting"] }],
    },
    {
      id: "hid",
      type: "custom",
      title: "Hidden Awards",
      hidden: true,
      items: [{ id: "h1", heading: "Secret Prize Winner", subheading: "", start: "", end: "", current: false, bullets: [], tags: [] }],
    },
  ];
  return doc;
}

const browser = findPrintBrowser();
const required = process.env.REQUIRE_PDF_BROWSER === "1";

async function printedText(templateId: TemplateId): Promise<{ text: string; pages: number }> {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Resume</title></head><body>${renderToStaticMarkup(
    createElement(ResumePaper, { doc: fixture(), templateId }),
  )}</body></html>`;
  const parsed = await pdfParse(await printHtmlToPdf(html));
  return { text: normalizeResumeText(parsed.text ?? ""), pages: parsed.numpages };
}

describe("a printed resume can be read back", { skip: !browser && !required ? "no Chrome or Edge found (set REQUIRE_PDF_BROWSER=1 to fail instead)" : false }, () => {
  before(() => {
    assert.ok(browser, "REQUIRE_PDF_BROWSER=1 but no Chrome or Edge was found");
  });

  for (const templateId of RESUME_TEMPLATES) {
    describe(`template ${templateId}`, () => {
      let result: { text: string; pages: number };
      before(async () => {
        result = await printedText(templateId);
      });

      it("the PDF has at least one page and non-empty text", () => {
        assert.ok(result.pages >= 1);
        assert.ok(result.text.length > 0);
      });

      it("the name, both employers, both date ranges and every bullet appear in the text", () => {
        for (const expected of [
          "Zoë Carter",
          "Northwind Traders",
          "Contoso Ltd",
          "Jan 2021 – Present",
          "Mar 2018 – Dec 2020",
          ...BULLETS_NORTHWIND,
          ...BULLETS_CONTOSO,
        ]) {
          assert.ok(result.text.includes(expected), `missing from the PDF text: ${expected}`);
        }
      });

      it("reading order: name before Northwind before Contoso, and each job's bullets in order", () => {
        const at = (needle: string) => result.text.indexOf(needle);
        const ordered = ["Zoë Carter", "Northwind Traders", ...BULLETS_NORTHWIND, "Contoso Ltd", ...BULLETS_CONTOSO].map(at);
        assert.ok(ordered.every((n) => n >= 0));
        assert.deepEqual(ordered, [...ordered].sort((a, b) => a - b));
      });

      it("a hidden section's text does not appear", () => {
        assert.ok(!result.text.includes("Hidden Awards"));
        assert.ok(!result.text.includes("Secret Prize Winner"));
      });

      it("fits two pages or fewer for this fixture", () => {
        assert.ok(result.pages <= 2, `got ${result.pages} pages`);
      });
    });
  }
});
