import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Application } from "../../applications.ts";
import type { PrepPackGuideCandidate } from "../../prep-pack/types.ts";
import type { BankQuestion } from "../../questions/match/match.ts";
import type { QuestionCompany } from "../../questions/taxonomy.ts";
import { interviewRows } from "../../prep-pack/interview-prompt.ts";
import { buildJobPrep, pickJobs, resumeTopics, skillChecklist, todayBlock } from "../connect.ts";
import type { PrepRow } from "../prep.ts";

const TODAY = "2026-12-27";

function app(partial: Partial<Application> & { id: string }): Application {
  return {
    user_id: "u1",
    company: "Acme",
    role: "Frontend engineer",
    status: "saved",
    applied_date: "2026-12-01",
    job_url: null,
    notes: null,
    salary_offered: null,
    contact_person: null,
    next_step: null,
    next_step_date: null,
    timeline: [],
    job_id: null,
    resume_document_id: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...partial,
  };
}

function bankQuestion(partial: Partial<BankQuestion> & { id: string; topic: string; skills: string[] }): BankQuestion {
  return {
    companySlug: "",
    title: `Question ${partial.id}`,
    role: "Software engineer",
    round: "technical",
    difficulty: "medium",
    experienceLevel: "any",
    driveType: "any",
    location: null,
    label: "practice",
    lastReportedOn: null,
    ...partial,
  };
}

const react = bankQuestion({ id: "r1", topic: "React", skills: ["react"], title: "What are hooks?" });
const react2 = bankQuestion({ id: "r2", topic: "React", skills: ["react"], title: "What is state?" });
const sql = bankQuestion({ id: "s1", topic: "MySQL", skills: ["sql", "mysql"], title: "Explain a join" });

function guide(partial: Partial<PrepPackGuideCandidate> & { id: string }): PrepPackGuideCandidate {
  return {
    company: "Globex",
    role: "Frontend engineer",
    level: null,
    difficulty: null,
    rounds: 3,
    avg_rating: null,
    price_inr: 100,
    roundNames: [],
    interview_round: null,
    skills: ["React"],
    content_confirmed_at: null,
    updated_at: null,
    published_at: null,
    stale: false,
    last_confirmed_label: "",
    stale_label: null,
    ...partial,
  };
}

describe("interviewRows", () => {
  it("keeps interview-stage rows, soonest next step first", () => {
    const rows = interviewRows(
      [
        app({ id: "applied", status: "applied" }),
        app({ id: "later", status: "interview", next_step_date: "2027-01-10" }),
        app({ id: "undated", status: "interview" }),
        app({ id: "soon", status: "interview", next_step_date: "2026-12-30" }),
      ],
      TODAY,
    );
    assert.deepEqual(rows.map((row) => [row.application.id, row.date]), [
      ["soon", "2026-12-30"],
      ["later", "2027-01-10"],
      ["undated", null],
    ]);
  });

  it("does not show a past date or an automatic follow-up date as the interview date", () => {
    const rows = interviewRows(
      [
        app({ id: "past", status: "interview", next_step_date: "2026-12-01" }),
        app({ id: "auto", status: "interview", next_step: "Follow up", next_step_date: "2027-01-02" }),
      ],
      TODAY,
    );
    assert.deepEqual(rows.map((row) => row.date), [null, null]);
  });
});

describe("pickJobs", () => {
  it("takes interview rows first, then saved rows, with the reason for each", () => {
    const picked = pickJobs(
      [
        app({ id: "old-saved", updated_at: "2026-12-02T00:00:00Z" }),
        app({ id: "new-saved", updated_at: "2026-12-20T00:00:00Z" }),
        app({ id: "rejected", status: "rejected" }),
        app({ id: "interview", status: "interview" }),
      ],
      TODAY,
      2,
    );
    assert.deepEqual(picked.map((job) => [job.application.id, job.why]), [
      ["interview", "At interview stage on your tracker"],
      ["new-saved", "Saved on your tracker"],
    ]);
  });
});

describe("resumeTopics", () => {
  it("suggests topics for skills the resume names, saying why", () => {
    const topics = resumeTopics({ skills: ["React"], text: "Built dashboards with React and SQL." }, [react, react2, sql]);
    assert.deepEqual(
      topics.map((t) => [t.topic, t.why]),
      [
        ["React", "Your resume mentions React"],
        ["MySQL", "Your resume mentions SQL"],
      ],
    );
    assert.equal(topics[0].href, "/interview-vault/questions?topic=React&round=all");
  });

  it("does not read a mechanical resume's words as software topics", () => {
    const testing = bankQuestion({ id: "t1", topic: "Testing", skills: ["testing"] });
    const design = bankQuestion({ id: "d1", topic: "System design", skills: ["system design"] });
    const resume = { skills: [], text: "Mechanical engineer. Unit testing of rigs and distributed systems." };
    assert.deepEqual(resumeTopics(resume, [testing, design]), []);
  });

  it("suggests nothing without a resume or without questions for its skills", () => {
    assert.deepEqual(resumeTopics({ skills: [], text: null }, [react]), []);
    assert.deepEqual(resumeTopics({ skills: ["Cooking"], text: "" }, [react]), []);
  });
});

describe("skillChecklist", () => {
  it("lists what is missing from the resume first and says who asks for each", () => {
    const list = skillChecklist({
      jobSkills: [
        { name: "react", source: "job_description" },
        { name: "typescript", source: "job_description" },
      ],
      guideSkills: ["TypeScript", "GraphQL"],
      resumeSkills: ["React"],
    });
    assert.deepEqual(list, [
      { skill: "typescript", onResume: false, why: "Asked in the job posting and listed in a matching guide" },
      { skill: "GraphQL", onResume: false, why: "Listed in a matching guide" },
      { skill: "react", onResume: true, why: "Asked in the job posting" },
    ]);
  });

  it("counts a skill written anywhere in the resume text, listed or not", () => {
    const list = skillChecklist({
      jobSkills: [],
      guideSkills: ["System Design", "CSS", "C++", "Java"],
      resumeSkills: [],
      resumeText: "Skills: CSS, C++, system design and JavaScript.",
    });
    assert.deepEqual(list.map((item) => [item.skill, item.onResume]), [
      ["Java", false],
      ["System Design", true],
      ["CSS", true],
      ["C++", true],
    ]);
  });

  it("claims nothing about the resume when there is none", () => {
    const [item] = skillChecklist({
      jobSkills: [{ name: "python", source: "role_focus" }],
      guideSkills: [],
      resumeSkills: [],
    });
    assert.deepEqual(item, { skill: "python", onResume: null, why: "Common for this role" });
  });
});

describe("buildJobPrep", () => {
  const companies: QuestionCompany[] = [{ slug: "acme", name: "Acme", jobKeys: [] }];
  const base = {
    application: app({ id: "a1" }),
    why: "Saved on your tracker",
    target: { title: "Frontend engineer", company: "Acme", description: "We need React and TypeScript." },
    guides: [guide({ id: "other" }), guide({ id: "same", company: "Acme", role: "Sales", skills: [] })],
    bank: { companies, questions: [react, sql], matchable: [react, sql] },
    resume: { skills: ["React"], text: null },
  };

  it("puts the same company's guide first and explains every suggestion", () => {
    const job = buildJobPrep(base);
    assert.deepEqual(job.guides.map((g) => g.id), ["same", "other"]);
    assert.equal(job.guides[0].why, "Same company");
    assert.ok(job.guides[1].why.length > 0);
    assert.deepEqual(job.questions.map((q) => [q.id, q.why]), [["r1", "The job mentions React"]]);
    assert.ok(job.checklist.some((item) => item.skill === "TypeScript" && item.onResume === false));
    assert.equal(job.applicationId, "a1");
  });

  it("lists the company's own bank questions before matched ones", () => {
    const own = bankQuestion({ id: "c1", topic: "arrays", skills: [], companySlug: "acme", title: "Reverse a list" });
    const job = buildJobPrep({ ...base, bank: { companies, questions: [react, own], matchable: [react] } });
    assert.deepEqual(job.questions.map((q) => q.id), ["c1", "r1"]);
    assert.equal(job.questions[0].why, "On our Acme page (Practice)");
  });

  it("never carries paid guide fields", () => {
    const job = buildJobPrep(base);
    assert.deepEqual(Object.keys(job.guides[0]).sort(), ["company", "href", "id", "role", "why"]);
  });
});

function row(partial: { id: string; status?: "revise" | "done"; updatedAt?: string; title?: string | null }): PrepRow {
  return {
    kind: "bank",
    questionId: partial.id,
    bookmarked: false,
    status: partial.status ?? "revise",
    note: "",
    lastSeenAt: null,
    updatedAt: partial.updatedAt ?? "2026-12-20T00:00:00Z",
    entry: {
      title: partial.title === undefined ? `Title ${partial.id}` : partial.title,
      context: "",
      href: `/interview-vault/questions/${partial.id}`,
      topic: "React",
      locked: partial.title === null,
    },
  };
}

describe("todayBlock", () => {
  const empty = { now: new Date("2026-12-27T06:00:00Z"), applications: [], rows: [], strengths: [], topics: [], answeredAt: [] };
  const cssTopic = { topic: "CSS", skill: "CSS", why: "Your resume mentions CSS", href: "/x" };

  it("orders interview, oldest revise mark, then weak topic, and stops at three", () => {
    const block = todayBlock({
      ...empty,
      applications: [app({ id: "a1", status: "interview", next_step_date: "2026-12-30" })],
      rows: [row({ id: "new", updatedAt: "2026-12-26T00:00:00Z" }), row({ id: "old" })],
      strengths: [{ topic: "SQL", rating: "Needs practice", answers: 3, covered: 2, points: 9, toRevise: 0 }],
      topics: [cssTopic],
    });
    assert.deepEqual(block.tasks.map((t) => [t.text, t.why]), [
      ["Prepare for Frontend engineer at Acme", "At interview stage on your tracker. Next step 30 Dec"],
      ["Practise again: Title old", "You marked it to revise, with 1 more"],
      ["Practise SQL", "You covered 2 of 9 points in your recent answers"],
    ]);
    assert.equal(block.tasks[0].href, "/prep-pack/countdown?application=a1");
  });

  it("falls back to a resume topic and skips locked questions", () => {
    const block = todayBlock({ ...empty, rows: [row({ id: "locked", title: null })], topics: [cssTopic] });
    assert.deepEqual(block.tasks.map((t) => t.text), ["Try a CSS question"]);
  });

  it("counts only today's activity, by India's date", () => {
    const block = todayBlock({
      ...empty,
      // 19:00 UTC on the 26th is already the 27th in India.
      rows: [row({ id: "a", status: "done", updatedAt: "2026-12-26T19:00:00Z" }), row({ id: "b" })],
      answeredAt: ["2026-12-27T01:00:00Z", "2026-12-26T01:00:00Z"],
    });
    assert.equal(block.marked, 1);
    assert.equal(block.answered, 1);
  });
});
