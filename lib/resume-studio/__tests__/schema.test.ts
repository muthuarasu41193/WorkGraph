import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  RESUME_LIMITS,
  RESUME_TEMPLATES,
  emptyResumeDocument,
  resumeDocumentSchema,
  type ResumeDocument,
  type SectionType,
} from "../schema.ts";

const SECTION_TYPES: SectionType[] = [
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "custom",
];

function bullet(n: number) {
  return { id: `b${n}`, text: `Bullet ${n}` };
}

function item(n: number, bullets = [bullet(1)]) {
  return {
    id: `i${n}`,
    heading: "Heading",
    subheading: "Sub",
    start: "2021-01",
    end: "",
    current: true,
    bullets,
    tags: ["a"],
  };
}

function section(type: SectionType, n: number) {
  return { id: `s${n}`, type, title: type, hidden: false, items: [item(n)] };
}

function validDoc(): ResumeDocument {
  return {
    schemaVersion: 1,
    header: {
      name: "Zoe Carter",
      headline: "Finance Manager",
      email: "zoe@example.test",
      phone: "+1 555 0100",
      location: "Pune",
      links: [{ label: "LinkedIn", url: "https://linkedin.com/in/zoe" }],
    },
    sections: SECTION_TYPES.map((type, index) => section(type, index)),
  };
}

describe("resume document schema", () => {
  it("accepts a document with every section type", () => {
    const parsed = resumeDocumentSchema.safeParse(validDoc());
    assert.equal(parsed.success, true);
  });

  it("rejects an unknown key at any level", () => {
    const onHeader = validDoc() as unknown as { header: Record<string, unknown> };
    onHeader.header.extra = "x";
    assert.equal(resumeDocumentSchema.safeParse(onHeader).success, false);

    const onSection = validDoc() as unknown as { sections: Record<string, unknown>[] };
    onSection.sections[0].extra = "x";
    assert.equal(resumeDocumentSchema.safeParse(onSection).success, false);

    const onBullet = validDoc();
    (onBullet.sections[0].items[0].bullets[0] as unknown as Record<string, unknown>).extra = "x";
    assert.equal(resumeDocumentSchema.safeParse(onBullet).success, false);
  });

  it("rejects a bullet over 600 characters", () => {
    const doc = validDoc();
    doc.sections[0].items[0].bullets[0].text = "x".repeat(RESUME_LIMITS.bulletText + 1);
    assert.equal(resumeDocumentSchema.safeParse(doc).success, false);
  });

  it("rejects more than 20 bullets in an item", () => {
    const doc = validDoc();
    doc.sections[0].items[0].bullets = Array.from({ length: RESUME_LIMITS.bulletsPerItem + 1 }, (_, n) =>
      bullet(n),
    );
    assert.equal(resumeDocumentSchema.safeParse(doc).success, false);
  });

  it("rejects more than 20 sections", () => {
    const doc = validDoc();
    doc.sections = Array.from({ length: RESUME_LIMITS.sections + 1 }, (_, n) => section("custom", n));
    assert.equal(resumeDocumentSchema.safeParse(doc).success, false);
  });

  it("rejects a section type that is not in the list", () => {
    const doc = validDoc() as unknown as { sections: Record<string, unknown>[] };
    doc.sections[0].type = "hobbies";
    assert.equal(resumeDocumentSchema.safeParse(doc).success, false);
  });

  it("rejects a bullet or item without an id", () => {
    const noBulletId = validDoc();
    delete (noBulletId.sections[0].items[0].bullets[0] as unknown as Record<string, unknown>).id;
    assert.equal(resumeDocumentSchema.safeParse(noBulletId).success, false);

    const noItemId = validDoc();
    delete (noItemId.sections[0].items[0] as unknown as Record<string, unknown>).id;
    assert.equal(resumeDocumentSchema.safeParse(noItemId).success, false);
  });

  it("parses the empty document", () => {
    const empty = emptyResumeDocument();
    assert.equal(resumeDocumentSchema.safeParse(empty).success, true);
    assert.deepEqual(empty.sections, []);
    assert.equal(empty.header.name, "");
  });

  it("rejects javascript: in a header link and accepts http, https and mailto", () => {
    const bad = validDoc();
    bad.header.links = [{ label: "x", url: "javascript:alert(1)" }];
    assert.equal(resumeDocumentSchema.safeParse(bad).success, false);

    const data = validDoc();
    data.header.links = [{ label: "x", url: "data:text/html,hi" }];
    assert.equal(resumeDocumentSchema.safeParse(data).success, false);

    for (const url of ["http://a.test", "https://a.test/b", "mailto:zoe@example.test"]) {
      const good = validDoc();
      good.header.links = [{ label: "x", url }];
      assert.equal(resumeDocumentSchema.safeParse(good).success, true, url);
    }
  });

  it("lists the two templates", () => {
    assert.deepEqual([...RESUME_TEMPLATES], ["plain", "compact"]);
  });
});
