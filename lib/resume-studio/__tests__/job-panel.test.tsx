import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { JobPanelView, type JobPanelViewProps } from "../../../components/resume-studio/JobPanel.tsx";
import { ResumeEditor } from "../../../components/resume-studio/ResumeEditor.tsx";
import { emptyResumeDocument, type ResumeDocument } from "../schema.ts";
import type { StoredResumeDocument } from "../store.ts";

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

const noop = () => {};

function props(over: Partial<JobPanelViewProps> = {}): JobPanelViewProps {
  return {
    doc: doc(),
    jobTitle: "Backend Engineer",
    company: "Acme",
    result: {
      suggestions: [
        {
          sourceId: "L1",
          bulletId: "b1",
          rewrite: "Built billing APIs in Python for payments reliability.",
          jobRequirement: "Python APIs",
          sourceText: "Built billing APIs in Python.",
        },
      ],
      gaps: [
        { requirement: "Kubernetes", tip: "Add only if true." },
        { requirement: "Led cross-functional teams across three regions", tip: "Needs your own detail." },
      ],
      privacy: null,
    },
    decisions: {},
    gapsDone: {},
    loading: false,
    error: null,
    limitNotice: null,
    upgradeHref: null,
    tracked: null,
    onRun: noop,
    onAccept: noop,
    onReject: noop,
    onAddSkill: noop,
    onDismissGap: noop,
    onTrack: noop,
    ...over,
  };
}

const render = (over: Partial<JobPanelViewProps> = {}) => renderToStaticMarkup(createElement(JobPanelView, props(over)));

describe("JobPanelView", () => {
  it("shows the old line, the new line and the job requirement it serves", () => {
    const html = render();
    assert.ok(html.includes("Built billing APIs in Python."));
    assert.ok(html.includes("Built billing APIs in Python for payments reliability."));
    assert.ok(html.includes("For: Python APIs"));
    assert.ok(html.includes("Accept"));
    assert.ok(html.includes("Reject"));
  });

  it("disables Accept and says why when the line changed", () => {
    const html = render({ doc: doc("Something I typed since.") });
    assert.ok(html.includes("This line changed since the suggestion was made."));
    assert.match(html, /<button[^>]*disabled[^>]*>Accept<\/button>/);
  });

  it("offers I have this only for a short skill name", () => {
    const html = render();
    assert.equal(html.split("I have this").length - 1, 1);
    assert.ok(html.includes("Add a bullet in your own words"));
  });

  it("hides the buttons once a choice is made", () => {
    const html = render({ decisions: { L1: "accepted" }, gapsDone: { Kubernetes: "added" } });
    assert.equal(html.includes(">Accept<"), false);
    assert.equal(html.includes("I have this"), false);
    assert.ok(html.includes("Applied to your resume."));
    assert.ok(html.includes("Added to your skills."));
  });

  it("states the privacy notice and that no detail is invented", () => {
    const html = render();
    assert.ok(html.includes("Groq"));
    assert.ok(html.includes("invented"));
  });

  it("shows the limit notice and the upgrade link on a 402", () => {
    const html = render({ result: null, limitNotice: "You have used your 2 tailoring runs.", upgradeHref: "/pricing" });
    assert.ok(html.includes("You have used your 2 tailoring runs."));
    assert.ok(html.includes('href="/pricing"'));
  });

  it("explains an empty result instead of showing nothing", () => {
    const html = render({ result: { suggestions: [], gaps: [], privacy: null } });
    assert.ok(html.includes("No safe rewrites were found."));
  });

  it("shows the tracker outcome", () => {
    assert.ok(render({ tracked: "moved" }).includes("Moved from Saved to Applied"));
    assert.ok(render({ tracked: "failed" }).includes("Could not update your tracker."));
  });
});

describe("ResumeEditor job tab", () => {
  function stored(targetJobId: string | null): StoredResumeDocument {
    return {
      id: "0b7e3f0e-1d8c-4a58-9a4d-5f7a1c2b3d4e",
      title: targetJobId ? "Resume for Acme" : "Base resume",
      isBase: targetJobId === null,
      templateId: "plain",
      version: 1,
      updatedAt: "2026-12-09T10:00:00.000Z",
      targetJobTitle: targetJobId ? "Backend Engineer" : null,
      targetCompany: targetJobId ? "Acme" : null,
      targetJobId,
      content: doc(),
    };
  }

  it("has a Job tab for a copy made for a job", () => {
    const html = renderToStaticMarkup(createElement(ResumeEditor, { initial: stored("ext-1") }));
    assert.ok(html.includes("Suggest changes for this job"));
    assert.ok(html.includes(">Job<"));
  });

  it("has no Job tab on the base resume", () => {
    const html = renderToStaticMarkup(createElement(ResumeEditor, { initial: stored(null) }));
    assert.equal(html.includes("Suggest changes for this job"), false);
    assert.equal(html.includes(">Job<"), false);
  });
});
