import assert from "node:assert/strict";
import { describe, it } from "node:test";
import mammoth from "mammoth";
import { Packer } from "docx";

import { defaultHeader, TEMPLATES } from "../document";
import { buildLetterDocx } from "../docx";

const header = defaultHeader(
  { name: "Ada Park", email: "ada@example.com", phone: "555 010 0000" },
  "Acme Corp",
  new Date(2026, 11, 11),
);

describe("Word download", () => {
  for (const template of TEMPLATES) {
    it(`keeps every part of the letter in the ${template.name} template`, async () => {
      const file = await Packer.toBuffer(
        buildLetterDocx({ templateId: template.id, header, body: "Dear team,\n\nFirst point.\n\nSincerely,\nAda Park" }),
      );
      const { value } = await mammoth.extractRawText({ buffer: file });
      for (const part of ["Ada Park", "ada@example.com", "555 010 0000", "December 11, 2026", "Hiring Manager", "Acme Corp", "Dear team,", "First point.", "Sincerely,"]) {
        assert.match(value, new RegExp(part, "i"), `${part} is missing`);
      }
      assert.ok(value.indexOf("Ada Park") < value.indexOf("Dear team,"), "sender comes before the body");
    });
  }
});
