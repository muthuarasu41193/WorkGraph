import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FOUNDER_NOTES } from "../founder-notes";

describe("FOUNDER_NOTES", () => {
  it("has six notes, earning from experience first", () => {
    assert.equal(FOUNDER_NOTES.length, 6);
    assert.equal(FOUNDER_NOTES[0].id, "earn");
    assert.match(FOUNDER_NOTES[0].highlight, /sell what you learned/);
  });

  it("marks a phrase that is word for word in each note", () => {
    for (const note of FOUNDER_NOTES) {
      assert.ok(note.quote.includes(note.highlight), note.id);
    }
  });

  it("gives every note its own key", () => {
    assert.equal(new Set(FOUNDER_NOTES.map((note) => note.id)).size, FOUNDER_NOTES.length);
  });

  it("says payouts are not open wherever it talks about income", () => {
    for (const note of FOUNDER_NOTES) {
      if (/income|earn/i.test(note.quote)) assert.match(note.quote, /Payouts are not open yet/, note.id);
    }
  });

  it("never quotes US dollars, since charging is in rupees", () => {
    for (const note of FOUNDER_NOTES) assert.doesNotMatch(note.quote, /dollar|USD|\$/i, note.id);
  });
});
