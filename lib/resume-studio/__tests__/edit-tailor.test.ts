import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addSkill, replaceBulletText } from "../edit.ts";
import { RESUME_LIMITS, emptyResumeDocument, type ResumeDocument, type ResumeItem } from "../schema.ts";

function item(over: Partial<ResumeItem> = {}): ResumeItem {
  return { id: "i-1", heading: "", subheading: "", start: "", end: "", current: false, bullets: [], tags: [], ...over };
}

function doc(): ResumeDocument {
  return {
    ...emptyResumeDocument(),
    sections: [
      {
        id: "s-exp",
        type: "experience",
        title: "Experience",
        hidden: false,
        items: [item({ bullets: [{ id: "b-1", text: "Built  billing APIs in Python." }, { id: "b-2", text: "Mentored two juniors." }] })],
      },
    ],
  };
}

function withSkills(tags: string[], hidden = false): ResumeDocument {
  const base = doc();
  return {
    ...base,
    sections: [...base.sections, { id: "s-skills", type: "skills", title: "Skills", hidden, items: [item({ id: "i-skills", tags })] }],
  };
}

let counter = 0;
const newId = () => `new-${++counter}`;

describe("replaceBulletText", () => {
  it("rewrites the bullet and leaves the original document alone", () => {
    const before = doc();
    const after = replaceBulletText(before, "b-1", "Built billing APIs in Python for payments.", "Built billing APIs in Python.");
    assert.equal(after.sections[0].items[0].bullets[0].text, "Built billing APIs in Python for payments.");
    assert.equal(before.sections[0].items[0].bullets[0].text, "Built  billing APIs in Python.");
    assert.equal(after.sections[0].items[0].bullets[1].text, "Mentored two juniors.");
  });

  it("returns the same document for an unknown bullet", () => {
    const before = doc();
    assert.equal(replaceBulletText(before, "nope", "x", "Built billing APIs in Python."), before);
  });

  it("returns the same document when the line changed since the model saw it", () => {
    const before = doc();
    assert.equal(replaceBulletText(before, "b-1", "New text", "Something the user typed since"), before);
  });

  it("returns the same document for empty or over-long text", () => {
    const before = doc();
    const old = "Built billing APIs in Python.";
    assert.equal(replaceBulletText(before, "b-1", "   ", old), before);
    assert.equal(replaceBulletText(before, "b-1", "x".repeat(RESUME_LIMITS.bulletText + 1), old), before);
  });

  it("returns the same document when the text is already the new text", () => {
    const before = doc();
    const old = "Built billing APIs in Python.";
    assert.equal(replaceBulletText(before, "b-1", "Built  billing APIs in Python.", old), before);
  });
});

describe("addSkill", () => {
  it("adds the skill to the existing skills section", () => {
    const after = addSkill(withSkills(["SQL"]), "  Kubernetes ", newId);
    assert.deepEqual(after.sections[1].items[0].tags, ["SQL", "Kubernetes"]);
  });

  it("creates a visible skills section when there is none", () => {
    const after = addSkill(doc(), "Kubernetes", newId);
    const section = after.sections[after.sections.length - 1];
    assert.equal(section.type, "skills");
    assert.equal(section.hidden, false);
    assert.deepEqual(section.items[0].tags, ["Kubernetes"]);
  });

  it("ignores a skill already listed, whatever its case", () => {
    const before = withSkills(["Python"]);
    assert.equal(addSkill(before, "python", newId), before);
  });

  it("ignores a blank skill", () => {
    const before = withSkills([]);
    assert.equal(addSkill(before, "   ", newId), before);
  });

  it("trims a skill to the tag length cap", () => {
    const after = addSkill(withSkills([]), "x".repeat(RESUME_LIMITS.tagChars + 20), newId);
    assert.equal(after.sections[1].items[0].tags[0].length, RESUME_LIMITS.tagChars);
  });

  it("starts a new skills item when the first one is full", () => {
    const full = Array.from({ length: RESUME_LIMITS.tagsPerItem }, (_, i) => `Skill${i}`);
    const after = addSkill(withSkills(full), "Kubernetes", newId);
    assert.equal(after.sections[1].items.length, 2);
    assert.deepEqual(after.sections[1].items[1].tags, ["Kubernetes"]);
  });

  it("does not change whether a hidden skills section is printed", () => {
    const after = addSkill(withSkills(["SQL"], true), "Kubernetes", newId);
    assert.equal(after.sections[1].hidden, true);
  });

  it("does nothing when there is no room for a new section", () => {
    const crowded = doc();
    crowded.sections = Array.from({ length: RESUME_LIMITS.sections }, (_, i) => ({
      id: `s-${i}`,
      type: "custom" as const,
      title: `Custom ${i}`,
      hidden: false,
      items: [],
    }));
    assert.equal(addSkill(crowded, "Kubernetes", newId), crowded);
  });
});
