import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildDocumentSource, documentSkills } from "../document-source.ts";
import { emptyResumeDocument, type ResumeDocument } from "../../resume-studio/schema.ts";

function doc(): ResumeDocument {
  return {
    ...emptyResumeDocument(),
    sections: [
      {
        id: "s-exp",
        type: "experience",
        title: "Experience",
        hidden: false,
        items: [
          {
            id: "i-1",
            heading: "Engineer",
            subheading: "Acme",
            start: "2022",
            end: "2024",
            current: false,
            bullets: [
              { id: "b-1", text: "Built billing APIs in Python." },
              { id: "b-2", text: "   " },
              { id: "b-3", text: "Cut  p95   latency by 30%." },
            ],
            tags: ["Python"],
          },
        ],
      },
      {
        id: "s-hidden",
        type: "projects",
        title: "Projects",
        hidden: true,
        items: [
          {
            id: "i-2",
            heading: "Side project",
            subheading: "",
            start: "",
            end: "",
            current: false,
            bullets: [{ id: "b-4", text: "Not printed, so not citable." }],
            tags: ["Rust"],
          },
        ],
      },
      {
        id: "s-skills",
        type: "skills",
        title: "Skills",
        hidden: false,
        items: [
          { id: "i-3", heading: "", subheading: "", start: "", end: "", current: false, bullets: [], tags: ["SQL", "python"] },
        ],
      },
    ],
  };
}

describe("buildDocumentSource", () => {
  it("numbers visible, non-blank bullets L1..Ln in document order", () => {
    const { source } = buildDocumentSource(doc());
    assert.deepEqual(
      source.lines.map((line) => [line.id, line.text]),
      [
        ["L1", "Built billing APIs in Python."],
        ["L2", "Cut p95 latency by 30%."],
      ],
    );
  });

  it("maps each line back to its section, item and bullet", () => {
    const { refs } = buildDocumentSource(doc());
    assert.deepEqual(refs.get("L2"), { sectionId: "s-exp", itemId: "i-1", bulletId: "b-3" });
    assert.equal(refs.has("L3"), false);
  });

  it("leaves out hidden sections", () => {
    const { source } = buildDocumentSource(doc());
    assert.equal(source.lines.some((line) => line.text.includes("Not printed")), false);
  });

  it("returns no lines for a document with no visible bullets", () => {
    const { source, refs } = buildDocumentSource(emptyResumeDocument());
    assert.equal(source.lines.length, 0);
    assert.equal(refs.size, 0);
  });

  it("stops at the resume character cap and says it truncated", () => {
    const long = doc();
    long.sections[0].items[0].bullets = Array.from({ length: 200 }, (_, i) => ({
      id: `b-${i}`,
      text: `Bullet ${i} ` + "word ".repeat(40),
    }));
    const { source } = buildDocumentSource(long);
    assert.equal(source.truncated, true);
    assert.ok(source.text.length <= 12_000);
    assert.ok(source.lines.length < 200);
  });
});

describe("documentSkills", () => {
  it("collects tags from visible sections without case-insensitive duplicates", () => {
    assert.deepEqual(documentSkills(doc()), ["Python", "SQL"]);
  });
});
