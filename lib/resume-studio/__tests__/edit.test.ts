import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addBullet,
  addCustomSection,
  addItem,
  blankItem,
  commit,
  moveBullet,
  moveSection,
  redo,
  replacePresent,
  removeBullet,
  removeItem,
  removeSection,
  renameSection,
  setSectionHidden,
  startHistory,
  undo,
  updateBullet,
  updateHeader,
  updateItem,
  withoutUnsavableLinks,
} from "../edit.ts";
import { RESUME_LIMITS, emptyResumeDocument, resumeDocumentSchema, type ResumeDocument } from "../schema.ts";

function fixture(): ResumeDocument {
  const doc = emptyResumeDocument();
  doc.header.name = "Zoe Carter";
  doc.sections = [
    {
      id: "s1",
      type: "experience",
      title: "Experience",
      hidden: false,
      items: [
        {
          id: "i1",
          heading: "Finance Manager",
          subheading: "Northwind",
          start: "2021-01",
          end: "",
          current: true,
          bullets: [
            { id: "b1", text: "One" },
            { id: "b2", text: "Two" },
            { id: "b3", text: "Three" },
          ],
          tags: [],
        },
      ],
    },
    {
      id: "s2",
      type: "education",
      title: "Education",
      hidden: false,
      items: [
        { id: "i2", heading: "B.Com", subheading: "Pune University", start: "", end: "2017", current: false, bullets: [], tags: [] },
      ],
    },
    { id: "s3", type: "custom", title: "Awards", hidden: false, items: [] },
  ];
  return doc;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

const bulletTexts = (doc: ResumeDocument, sectionId = "s1") =>
  doc.sections.find((s) => s.id === sectionId)?.items[0].bullets.map((b) => b.text);

describe("edit operations never change their input", () => {
  it("returns a changed copy and leaves a frozen input untouched", () => {
    const original = deepFreeze(fixture());
    const snapshot = JSON.stringify(original);
    const results = [
      moveSection(original, 0, 1),
      moveBullet(original, "s1", "i1", 0, 2),
      setSectionHidden(original, "s1", true),
      renameSection(original, "s1", "Work"),
      addCustomSection(original, { id: "s9", title: "Languages" }),
      removeSection(original, "s3"),
      updateHeader(original, { name: "Z Carter" }),
      addItem(original, "s3", blankItem("i9")),
      updateItem(original, "s1", "i1", { heading: "Head of Finance" }),
      removeItem(original, "s2", "i2"),
      updateBullet(original, "s1", "i1", "b1", "Changed"),
      addBullet(original, "s1", "i1", { id: "b9", text: "New" }),
      removeBullet(original, "s1", "i1", "b1"),
    ];
    for (const result of results) assert.notEqual(result, original);
    assert.equal(JSON.stringify(original), snapshot);
  });

  it("keeps every result a valid document", () => {
    const original = fixture();
    const results = [
      moveSection(original, 2, 0),
      addCustomSection(original, { id: "s9", title: "Languages" }),
      addItem(original, "s3", blankItem("i9")),
      updateItem(original, "s1", "i1", { tags: ["a", "b"], current: false, end: "2023-05" }),
      addBullet(original, "s1", "i1", { id: "b9", text: "New" }),
    ];
    for (const result of results) assert.equal(resumeDocumentSchema.safeParse(result).success, true);
  });
});

describe("reordering", () => {
  it("moves a section and keeps every id", () => {
    const moved = moveSection(fixture(), 0, 2);
    assert.deepEqual(moved.sections.map((s) => s.id), ["s2", "s3", "s1"]);
  });

  it("moves a bullet within its item", () => {
    const moved = moveBullet(fixture(), "s1", "i1", 0, 2);
    assert.deepEqual(bulletTexts(moved), ["Two", "Three", "One"]);
    assert.deepEqual(bulletTexts(moveBullet(moved, "s1", "i1", 2, 0)), ["One", "Two", "Three"]);
  });

  it("returns the same document for an out-of-range or unchanged move", () => {
    const doc = fixture();
    assert.equal(moveSection(doc, -1, 0), doc);
    assert.equal(moveSection(doc, 0, 3), doc);
    assert.equal(moveSection(doc, 1, 1), doc);
    assert.equal(moveBullet(doc, "s1", "i1", 0, 3), doc);
    assert.equal(moveBullet(doc, "s1", "i1", 1, 1), doc);
    assert.equal(moveBullet(doc, "nope", "i1", 0, 1), doc);
    assert.equal(moveBullet(doc, "s1", "nope", 0, 1), doc);
  });
});

describe("sections", () => {
  it("hides and shows a section, and ignores a no-op or unknown id", () => {
    const doc = fixture();
    const hidden = setSectionHidden(doc, "s1", true);
    assert.equal(hidden.sections[0].hidden, true);
    assert.equal(setSectionHidden(hidden, "s1", false).sections[0].hidden, false);
    assert.equal(setSectionHidden(doc, "s1", false), doc);
    assert.equal(setSectionHidden(doc, "nope", true), doc);
  });

  it("adds a custom section at the end with no items", () => {
    const added = addCustomSection(fixture(), { id: "s9", title: "  Languages  " });
    const last = added.sections[added.sections.length - 1];
    assert.deepEqual({ id: last.id, type: last.type, title: last.title, hidden: last.hidden, items: last.items }, {
      id: "s9",
      type: "custom",
      title: "Languages",
      hidden: false,
      items: [],
    });
  });

  it("refuses a blank title and a 21st section", () => {
    const doc = fixture();
    assert.equal(addCustomSection(doc, { id: "s9", title: "   " }), doc);
    let full = doc;
    for (let n = 0; full.sections.length < RESUME_LIMITS.sections; n += 1) {
      full = addCustomSection(full, { id: `x${n}`, title: `Extra ${n}` });
    }
    assert.equal(full.sections.length, RESUME_LIMITS.sections);
    assert.equal(addCustomSection(full, { id: "over", title: "Over" }), full);
  });

  it("renames a section but not to a blank title", () => {
    const doc = fixture();
    assert.equal(renameSection(doc, "s1", " Work history ").sections[0].title, "Work history");
    assert.equal(renameSection(doc, "s1", "  "), doc);
    assert.equal(renameSection(doc, "nope", "x"), doc);
  });

  it("removes a custom section only", () => {
    const doc = fixture();
    assert.deepEqual(removeSection(doc, "s3").sections.map((s) => s.id), ["s1", "s2"]);
    assert.equal(removeSection(doc, "s1"), doc);
    assert.equal(removeSection(doc, "nope"), doc);
  });
});

describe("header and items", () => {
  it("patches header fields and leaves the rest alone", () => {
    const updated = updateHeader(fixture(), { name: "Z Carter", links: [{ label: "Site", url: "https://a.test" }] });
    assert.equal(updated.header.name, "Z Carter");
    assert.equal(updated.header.headline, "");
    assert.deepEqual(updated.header.links, [{ label: "Site", url: "https://a.test" }]);
  });

  it("adds, updates and removes an item", () => {
    const withItem = addItem(fixture(), "s3", blankItem("i9"));
    assert.equal(withItem.sections[2].items[0].id, "i9");
    const edited = updateItem(withItem, "s3", "i9", { heading: "Best Team Award", start: "2022" });
    assert.equal(edited.sections[2].items[0].heading, "Best Team Award");
    assert.equal(edited.sections[2].items[0].start, "2022");
    const gone = removeItem(edited, "s3", "i9");
    assert.deepEqual(gone.sections[2].items, []);
  });

  it("returns the same document for unknown ids and a 51st item", () => {
    const doc = fixture();
    assert.equal(addItem(doc, "nope", blankItem("i9")), doc);
    assert.equal(updateItem(doc, "s1", "nope", { heading: "x" }), doc);
    assert.equal(removeItem(doc, "s1", "nope"), doc);
    let full = doc;
    for (let n = 0; full.sections[2].items.length < RESUME_LIMITS.itemsPerSection; n += 1) {
      full = addItem(full, "s3", blankItem(`n${n}`));
    }
    assert.equal(addItem(full, "s3", blankItem("over")), full);
  });
});

describe("bullets", () => {
  it("updates, adds at the end, and removes a bullet by id", () => {
    const doc = fixture();
    assert.deepEqual(bulletTexts(updateBullet(doc, "s1", "i1", "b2", "Changed")), ["One", "Changed", "Three"]);
    assert.deepEqual(bulletTexts(addBullet(doc, "s1", "i1", { id: "b9", text: "New" })), ["One", "Two", "Three", "New"]);
    assert.deepEqual(bulletTexts(removeBullet(doc, "s1", "i1", "b2")), ["One", "Three"]);
  });

  it("returns the same document for unknown ids, unchanged text and a 21st bullet", () => {
    const doc = fixture();
    assert.equal(updateBullet(doc, "s1", "i1", "nope", "x"), doc);
    assert.equal(updateBullet(doc, "s1", "i1", "b1", "One"), doc);
    assert.equal(removeBullet(doc, "s1", "i1", "nope"), doc);
    assert.equal(addBullet(doc, "nope", "i1", { id: "b9", text: "x" }), doc);
    let full = doc;
    for (let n = 0; full.sections[0].items[0].bullets.length < RESUME_LIMITS.bulletsPerItem; n += 1) {
      full = addBullet(full, "s1", "i1", { id: `n${n}`, text: "x" });
    }
    assert.equal(addBullet(full, "s1", "i1", { id: "over", text: "x" }), full);
  });
});

describe("undo history", () => {
  it("commits, undoes and redoes", () => {
    const a = fixture();
    const b = updateHeader(a, { name: "B" });
    const c = updateHeader(b, { name: "C" });
    let history = startHistory(a);
    history = commit(history, b);
    history = commit(history, c);
    assert.equal(history.present.header.name, "C");
    history = undo(history);
    assert.equal(history.present.header.name, "B");
    history = undo(history);
    assert.equal(history.present.header.name, "Zoe Carter");
    history = redo(history);
    assert.equal(history.present.header.name, "B");
  });

  it("does nothing when there is nothing to undo or redo", () => {
    const history = startHistory(fixture());
    assert.equal(undo(history), history);
    assert.equal(redo(history), history);
  });

  it("clears the redo stack on a new commit", () => {
    const a = fixture();
    let history = startHistory(a);
    history = commit(history, updateHeader(a, { name: "B" }));
    history = undo(history);
    assert.equal(history.future.length, 1);
    history = commit(history, updateHeader(a, { name: "D" }));
    assert.equal(history.future.length, 0);
    assert.equal(redo(history), history);
  });

  it("ignores a commit that changes nothing", () => {
    const a = fixture();
    const history = startHistory(a);
    assert.equal(commit(history, a), history);
  });

  it("keeps at most 50 steps of history", () => {
    let history = startHistory(fixture());
    for (let n = 0; n < 51; n += 1) history = commit(history, updateHeader(history.present, { name: `N${n}` }));
    assert.equal(history.past.length, 50);
    assert.equal(history.past[0].header.name, "N0");
    assert.equal(history.present.header.name, "N50");
  });
  it("replaces the present without adding a step, so typing can be one undo", () => {
    const a = fixture();
    let history = startHistory(a);
    history = commit(history, updateHeader(a, { name: "B" }));
    const merged = replacePresent(history, updateHeader(a, { name: "BC" }));
    assert.equal(merged.present.header.name, "BC");
    assert.equal(merged.past.length, 1);
    assert.equal(undo(merged).present.header.name, "Zoe Carter");
    assert.equal(replacePresent(history, history.present), history);
  });
});

describe("links that cannot be saved yet", () => {
  it("drops blank and unsafe links and keeps good ones", () => {
    const doc = updateHeader(fixture(), {
      links: [
        { label: "Site", url: "https://a.test" },
        { label: "", url: "" },
        { label: "Typing", url: "linkedin.com/in/zoe" },
        { label: "Bad", url: "javascript:alert(1)" },
      ],
    });
    const savable = withoutUnsavableLinks(doc);
    assert.deepEqual(savable.header.links, [{ label: "Site", url: "https://a.test" }]);
    assert.equal(resumeDocumentSchema.safeParse(savable).success, true);
    assert.equal(doc.header.links.length, 4, "the editor's own copy is not changed");
  });

  it("returns the same document when every link is fine", () => {
    const doc = fixture();
    assert.equal(withoutUnsavableLinks(doc), doc);
  });
});
