import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emptyResumeDocument, type ResumeDocument } from "../schema.ts";
import {
  acceptSuggestion,
  addConfirmedSkill,
  parseTailorResponse,
  skillForGap,
  suggestionStatus,
  type TailorSuggestion,
} from "../tailor-panel.ts";

function doc(text = "Built billing APIs in Python."): ResumeDocument {
  return {
    ...emptyResumeDocument(),
    sections: [
      {
        id: "s1",
        type: "experience",
        title: "Experience",
        hidden: false,
        items: [{ id: "i1", heading: "Engineer", subheading: "Acme", start: "", end: "", current: false, bullets: [{ id: "b1", text }], tags: [] }],
      },
    ],
  };
}

const suggestion: TailorSuggestion = {
  sourceId: "L1",
  bulletId: "b1",
  rewrite: "Built billing APIs in Python for payments reliability.",
  jobRequirement: "APIs",
  sourceText: "Built billing APIs in Python.",
};

describe("suggestionStatus and acceptSuggestion", () => {
  it("is ready while the bullet still reads as the model saw it", () => {
    assert.equal(suggestionStatus(doc(), suggestion), "ready");
  });

  it("is changed once the user has edited the bullet", () => {
    assert.equal(suggestionStatus(doc("Something I typed since."), suggestion), "changed");
  });

  it("is changed when the bullet is gone", () => {
    assert.equal(suggestionStatus(emptyResumeDocument(), suggestion), "changed");
  });

  it("accept rewrites only that bullet", () => {
    const after = acceptSuggestion(doc(), suggestion);
    assert.equal(after.sections[0].items[0].bullets[0].text, suggestion.rewrite);
  });

  it("accept does nothing on a changed bullet", () => {
    const edited = doc("Something I typed since.");
    assert.equal(acceptSuggestion(edited, suggestion), edited);
  });
});

describe("gaps and skills", () => {
  it("offers a skill button only for a short tool or skill name", () => {
    assert.equal(skillForGap({ requirement: "Kubernetes", tip: "t" }), "Kubernetes");
    assert.equal(skillForGap({ requirement: "Machine learning", tip: "t" }), "Machine learning");
    assert.equal(skillForGap({ requirement: "Led cross-functional teams across three regions", tip: "t" }), null);
    assert.equal(skillForGap({ requirement: "   ", tip: "t" }), null);
  });

  it("adds a confirmed skill and leaves the bullets alone", () => {
    let n = 0;
    const before = doc();
    const after = addConfirmedSkill(before, { requirement: "Kubernetes", tip: "t" }, () => `id-${++n}`);
    const skills = after.sections.find((section) => section.type === "skills");
    assert.deepEqual(skills?.items[0].tags, ["Kubernetes"]);
    assert.deepEqual(after.sections[0], before.sections[0]);
  });

  it("changes nothing for a gap that needs the user's own words", () => {
    const before = doc();
    const after = addConfirmedSkill(before, { requirement: "Led cross-functional teams across three regions", tip: "t" }, () => "x");
    assert.equal(after, before);
  });
});

describe("parseTailorResponse", () => {
  it("keeps well-formed suggestions and gaps and drops the rest", () => {
    const result = parseTailorResponse({
      suggestions: [suggestion, { sourceId: "L2", bulletId: null, rewrite: "x", sourceText: "y" }, 7, null],
      gaps: [{ requirement: "Kubernetes", tip: "Add only if true." }, { requirement: 1 }],
      privacy: "  Sent to Groq.  ",
    });
    assert.equal(result.suggestions.length, 1);
    assert.equal(result.gaps.length, 1);
    assert.equal(result.privacy, "Sent to Groq.");
  });

  it("returns empty lists for a body that is not the expected shape", () => {
    assert.deepEqual(parseTailorResponse("nope"), { suggestions: [], gaps: [], privacy: null });
    assert.deepEqual(parseTailorResponse(null), { suggestions: [], gaps: [], privacy: null });
  });
});
