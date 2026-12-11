import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import pdfParse from "pdf-parse/lib/pdf-parse.js";

import { CoverLetterPaper } from "../../../components/cover-letters/CoverLetterPaper";
import { findPrintBrowser, printHtmlToPdf } from "../../resume-studio/__tests__/helpers/print-to-pdf";
import { defaultHeader, TEMPLATES } from "../document";
import { LETTER_PAPER_CSS, LETTER_PRINT_CSS } from "../paper-css";

const header = defaultHeader({ name: "Ada Park", email: "ada@example.com" }, "Northwind", new Date(2026, 11, 11));
const body = `Dear Hiring Manager,\n\n${"I build billing systems that finance can trust. ".repeat(20)}\n\nSincerely,\nAda Park`;

describe("cover letter PDF", { skip: findPrintBrowser() ? false : "no Chrome or Edge" }, () => {
  for (const template of TEMPLATES) {
    it(`prints the ${template.name} template as one page with only the letter`, async () => {
      const sheet = renderToStaticMarkup(createElement(CoverLetterPaper, { doc: { templateId: template.id, header, body } }));
      // The same arrangement as on screen: the app page, with the print copy beside it on <body>.
      const pdf = await printHtmlToPdf(
        `<!doctype html><meta charset="utf-8"><style>${LETTER_PAPER_CSS}${LETTER_PRINT_CSS}</style>` +
          `<body><main>APP PAGE CHROME</main><div class="wg-letter-print">${sheet}</div></body>`,
      );
      const { numpages, text } = await pdfParse(new Uint8Array(pdf) as Buffer);
      assert.equal(numpages, 1);
      assert.match(text, /Ada Park/i);
      assert.match(text, /Northwind/);
      assert.match(text, /Sincerely/);
      assert.doesNotMatch(text, /APP PAGE CHROME/);
    });
  }
});
