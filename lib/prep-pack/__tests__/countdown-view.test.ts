import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { QuestionSummary } from "../../questions/taxonomy.ts";
import { buildPrepPack } from "../build.ts";
import { buildCountdownView, findQuestionCompany, packRequest, pickQuestions } from "../countdown-view.ts";

const companies = [{ slug: "tcs", name: "TCS", jobKeys: ["tata consultancy services"] }];

function question(partial: Partial<QuestionSummary> & { id: string }): QuestionSummary {
  return {
    companySlug: "tcs",
    title: `Question ${partial.id}`,
    role: "Software engineer",
    round: "coding",
    topic: "arrays",
    difficulty: "easy",
    experienceLevel: "any",
    driveType: "any",
    location: null,
    label: "practice",
    lastReportedOn: null,
    ...partial,
  };
}

describe("findQuestionCompany", () => {
  it("matches the name or a job key, whatever the punctuation", () => {
    assert.equal(findQuestionCompany(companies, "tcs")?.slug, "tcs");
    assert.equal(findQuestionCompany(companies, "Tata Consultancy Services.")?.slug, "tcs");
    assert.equal(findQuestionCompany(companies, "Acme"), null);
    assert.equal(findQuestionCompany(companies, ""), null);
  });
});

describe("pickQuestions", () => {
  it("puts reported first, then this role, and skips other companies", () => {
    const picked = pickQuestions(
      [
        question({ id: "other-role", role: "Sales" }),
        question({ id: "mine" }),
        question({ id: "reported", label: "reported", role: "Sales" }),
        question({ id: "elsewhere", companySlug: "infosys" }),
      ],
      "tcs",
      "Senior Software Engineer",
    );
    assert.deepEqual(picked.map((q) => q.id), ["reported", "mine", "other-role"]);
    assert.equal(picked[0].label, "Reported");
  });
});

describe("buildCountdownView", () => {
  const target = {
    title: "Backend Engineer",
    company: "TCS",
    description: "We need a backend engineer with Python, Docker and Kubernetes experience to build APIs.",
  };

  it("finds resume gaps from the posting and counts skills written in the resume text", () => {
    const view = buildCountdownView({
      today: "2026-12-21",
      interviewDate: "2026-12-26",
      target,
      pack: buildPrepPack({ ...packRequest(target), guides: [] }),
      resume: { skills: ["Python"], text: "Shipped services with Docker." },
      bank: { companies, questions: [question({ id: "q1" })] },
    });
    assert.deepEqual(view.gaps.map((s) => s.toLowerCase()), ["kubernetes"]);
    assert.equal(view.questionCount, 1);
    assert.equal(view.plan.days.length, 5);
  });

  it("still makes a plan with no posting, resume or question bank", () => {
    const bare = { title: "Analyst", company: "Acme", description: "" };
    const view = buildCountdownView({
      today: "2026-12-21",
      interviewDate: "2026-12-28",
      target: bare,
      pack: buildPrepPack({ ...packRequest(bare), guides: [] }),
      resume: { skills: [], text: null },
      bank: { companies: [], questions: [] },
    });
    assert.equal(view.resumeKnown, false);
    assert.deepEqual(view.gaps, []);
    assert.ok(view.plan.days.every((day) => day.tasks.length > 0));
  });
});
