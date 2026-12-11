import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  contactItems,
  defaultHeader,
  letterFileName,
  paragraphs,
  parseHeader,
  parseTemplateId,
  toPlainText,
} from "../document";

const NOW = new Date(2026, 11, 11);
const header = defaultHeader(
  { name: "Ada Park", email: "ada@example.com", phone: "", location: "Austin, TX" },
  "Acme Corp",
  NOW,
);

describe("cover letter document", () => {
  it("fills the header from contact details, the company and today's date", () => {
    assert.equal(header.name, "Ada Park");
    assert.equal(header.phone, "");
    assert.equal(header.date, "December 11, 2026");
    assert.equal(header.recipient, "Hiring Manager\nAcme Corp");
    assert.equal(header.ink, "black");
  });

  it("splits the body on blank lines and keeps single line breaks", () => {
    assert.deepEqual(paragraphs("Dear team,\r\n\r\nFirst.\n\n\n\nSincerely,\nAda\n"), [
      "Dear team,",
      "First.",
      "Sincerely,\nAda",
    ]);
    assert.deepEqual(paragraphs("   "), []);
  });

  it("lists only the contact details that are filled in", () => {
    assert.deepEqual(contactItems(header), ["ada@example.com", "Austin, TX"]);
  });

  it("writes plain text with sender, date, recipient and body", () => {
    const text = toPlainText({ templateId: "plain", header, body: "Dear team,\n\nHello." });
    assert.equal(
      text,
      "Ada Park\nada@example.com | Austin, TX\n\nDecember 11, 2026\n\nHiring Manager\nAcme Corp\n\nDear team,\n\nHello.\n",
    );
  });

  it("builds a safe file name", () => {
    assert.equal(letterFileName("Ada Park", "Acme / Co.", "docx"), "Cover-letter-Ada-Park-Acme-Co.docx");
    assert.equal(letterFileName("", "", "txt"), "Cover-letter.txt");
  });

  it("falls back when stored template or header data is missing or malformed", () => {
    assert.equal(parseTemplateId("nope"), "plain");
    assert.equal(parseTemplateId("margin"), "margin");
    assert.deepEqual(parseHeader(null, header), header);
    assert.equal(parseHeader({ name: "Bo", ink: "pink", phone: 5 }, header).name, "Bo");
    assert.equal(parseHeader({ ink: "pink" }, header).ink, "black");
    assert.equal(parseHeader({ phone: 5 }, header).phone, "");
  });
});
