import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emptyResumeDocument, type ResumeDocument } from "../../resume-studio/schema.ts";
import { checkResumeFile, type FileCheckId, type FileCheckResult } from "../services/ats-analyzer.ts";
import { FULL_HEADER, docWith, item, section, strongResume, weakResume, words } from "./helpers/resume-fixtures.ts";

const ORDER: FileCheckId[] = ["contact", "experience", "bullets", "skills", "summary", "education", "dates", "length"];
const MAX: Record<FileCheckId, number> = {
  contact: 15,
  experience: 25,
  bullets: 20,
  skills: 10,
  summary: 10,
  education: 10,
  dates: 5,
  length: 5,
};

function part(result: FileCheckResult, id: FileCheckId) {
  const found = result.sections.find((entry) => entry.id === id);
  assert.ok(found, `section ${id} missing`);
  return found;
}

function points(doc: ResumeDocument, id: FileCheckId): number {
  return part(checkResumeFile(doc), id).points;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as object)) deepFreeze(child);
  }
  return value;
}

const withHeader = (header: Partial<ResumeDocument["header"]>) => docWith([], { ...FULL_HEADER, ...header });
const summaryOf = (text: string, hidden = false) => docWith([section("summary", "Summary", [item({}, [text])], hidden)]);

describe("checkResumeFile shape", () => {
  it("empty document scores 0 with eight sections in spec order and max total 100", () => {
    const result = checkResumeFile(emptyResumeDocument());
    assert.equal(result.score, 0);
    assert.deepEqual(result.sections.map((entry) => entry.id), ORDER);
    assert.equal(result.sections.reduce((sum, entry) => sum + entry.max, 0), 100);
    for (const entry of result.sections) assert.equal(entry.max, MAX[entry.id]);
  });

  it("same input twice gives deep-equal results and a deep-frozen input is not mutated", () => {
    const doc = deepFreeze(strongResume());
    assert.deepEqual(checkResumeFile(doc), checkResumeFile(doc));
  });
});

describe("contact", () => {
  it("name, email, phone and location give 15", () => {
    assert.equal(points(withHeader({}), "contact"), 15);
  });

  it("each missing field removes its 4, 4, 4 or 3", () => {
    assert.equal(points(withHeader({ name: "" }), "contact"), 11);
    assert.equal(points(withHeader({ email: "" }), "contact"), 11);
    assert.equal(points(withHeader({ phone: "" }), "contact"), 11);
    assert.equal(points(withHeader({ location: "" }), "contact"), 12);
  });

  it("a spaces-only name counts as missing", () => {
    assert.equal(points(withHeader({ name: "   " }), "contact"), 11);
  });

  it("an email that is not an address counts as missing", () => {
    assert.equal(points(withHeader({ email: "zoe at example" }), "contact"), 11);
  });

  it("a phone with 6 digits fails and 10 digits passes", () => {
    assert.equal(points(withHeader({ phone: "12 34 56" }), "contact"), 11);
    assert.equal(points(withHeader({ phone: "(415) 555-0134" }), "contact"), 15);
  });
});

describe("summary", () => {
  it("60 words give 10", () => {
    const result = checkResumeFile(summaryOf(words(60)));
    assert.equal(part(result, "summary").points, 10);
    assert.equal(part(result, "summary").status, "good");
  });

  it("120 words give 5", () => {
    assert.equal(points(summaryOf(words(120)), "summary"), 5);
  });

  it("one 200-word paragraph gives 0, status critical, and the observation names the length", () => {
    const entry = part(checkResumeFile(summaryOf(words(200))), "summary");
    assert.equal(entry.points, 0);
    assert.equal(entry.status, "critical");
    assert.ok(entry.observation.includes("200"));
  });

  it("no summary gives 0", () => {
    assert.equal(points(docWith([]), "summary"), 0);
  });
});

describe("education", () => {
  it("one item with a heading gives 10", () => {
    const doc = docWith([section("education", "Education", [item({ heading: "BSc Accounting" })])]);
    assert.equal(points(doc, "education"), 10);
  });

  it("a spaces-only heading gives 0", () => {
    const doc = docWith([section("education", "Education", [item({ heading: "   " })])]);
    assert.equal(points(doc, "education"), 0);
  });
});

describe("skills", () => {
  it("tags Excel, excel and SQL are 2 distinct and give 5", () => {
    const doc = docWith([section("skills", "Skills", [item({ tags: ["Excel", "excel", " SQL "] })])]);
    assert.equal(points(doc, "skills"), 5);
  });

  it("three distinct tags give 10", () => {
    const doc = docWith([section("skills", "Skills", [item({ tags: ["Excel", "SQL", "Audit"] })])]);
    assert.equal(points(doc, "skills"), 10);
  });

  it("no tags give 0 and critical", () => {
    const entry = part(checkResumeFile(docWith([section("skills", "Skills", [item({ tags: [] })])])), "skills");
    assert.equal(entry.points, 0);
    assert.equal(entry.status, "critical");
  });
});

describe("hidden sections", () => {
  it("hidden summary, skills and education sections with full content each score 0", () => {
    const doc = docWith([
      section("summary", "Summary", [item({}, [words(40)])], true),
      section("skills", "Skills", [item({ tags: ["Excel", "SQL", "Audit"] })], true),
      section("education", "Education", [item({ heading: "BSc Accounting" })], true),
    ]);
    assert.equal(points(doc, "summary"), 0);
    assert.equal(points(doc, "skills"), 0);
    assert.equal(points(doc, "education"), 0);
  });
});

describe("fixtures", () => {
  it("the weak resume does not score 100", () => {
    assert.ok(checkResumeFile(weakResume()).score < 100);
  });
});
