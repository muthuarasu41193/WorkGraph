import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleQuestionAdminAction, type QuestionAdminStore } from "../admin.ts";
import { filterQuery, filterQuestions, paginate, parseFilters } from "../filters.ts";
import type { QuestionSummary } from "../taxonomy.ts";

const base: QuestionSummary = {
  id: "a",
  companySlug: "acme",
  title: "Reverse a list",
  role: "Engineer",
  round: "coding",
  topic: "Arrays",
  difficulty: "easy",
  experienceLevel: "any",
  driveType: "any",
  location: null,
  label: "practice",
  lastReportedOn: null,
};
const reported: QuestionSummary = {
  ...base,
  id: "b",
  companySlug: "globex",
  experienceLevel: "fresher",
  driveType: "campus",
  location: "Pune",
  label: "reported",
  lastReportedOn: "2026-12-01",
};
const ids = (rows: QuestionSummary[]) => rows.map((row) => row.id);
const now = new Date("2026-12-19T00:00:00Z");

describe("question filters", () => {
  it("drops unknown values from the address", () => {
    const filters = parseFilters({ round: "nope", difficulty: "easy", recency: "7", page: "-3", label: "predicted" });
    assert.equal(filters.round, undefined);
    assert.equal(filters.difficulty, "easy");
    assert.equal(filters.recency, undefined);
    assert.equal(filters.label, undefined);
    assert.equal(filters.page, 1);
  });

  it("treats 'any' as matching both choices", () => {
    assert.deepEqual(ids(filterQuestions([base, reported], { experience: "experienced", page: 1 })), ["a"]);
    assert.deepEqual(ids(filterQuestions([base, reported], { drive: "campus", page: 1 })), ["a", "b"]);
  });

  it("applies recency to reported questions only", () => {
    assert.deepEqual(ids(filterQuestions([base, reported], { recency: 30, page: 1 }, now)), ["b"]);
  });

  it("builds a shareable address and clamps the page", () => {
    assert.equal(filterQuery({ company: "acme", page: 1 }, { page: 2 }), "?company=acme&page=2");
    assert.deepEqual(paginate([1, 2, 3], 9), { items: [1, 2, 3], page: 1, pages: 1 });
  });
});

function fakeStore() {
  const calls: string[] = [];
  const store: QuestionAdminStore = {
    insertAudit: async () => (calls.push("audit"), { kind: "ok", value: null }),
    saveQuestion: async () => (calls.push("save"), { kind: "ok", value: { id: "x" } }),
    setReviewed: async () => (calls.push("review"), { kind: "ok", value: true }),
    saveCompany: async () => (calls.push("company"), { kind: "ok", value: null }),
  };
  return { calls, store };
}

const admin = { id: "11111111-1111-4111-8111-111111111111", role: "admin" as const };
const question = {
  action: "save_question",
  companySlug: "acme",
  title: "Reverse a linked list",
  role: "Engineer",
  round: "coding",
  topic: "Lists",
  difficulty: "easy",
  experienceLevel: "any",
  driveType: "any",
  location: "",
  label: "practice",
  status: "published",
  lastReportedOn: "",
  body: "Text",
  checklist: ["Point"],
};

describe("question admin actions", () => {
  it("refuses read-only staff before anything happens", async () => {
    const { calls, store } = fakeStore();
    const result = await handleQuestionAdminAction({ store }, { ...admin, role: "support" }, question);
    assert.equal(result.ok, false);
    assert.deepEqual(calls, []);
  });

  it("writes the audit entry before the change", async () => {
    const { calls, store } = fakeStore();
    assert.equal((await handleQuestionAdminAction({ store }, admin, question)).ok, true);
    assert.deepEqual(calls, ["audit", "save"]);
  });

  it("never gives a practice question a reported date", async () => {
    const { calls, store } = fakeStore();
    const result = await handleQuestionAdminAction({ store }, admin, { ...question, lastReportedOn: "2026-12-01" });
    assert.equal(result.ok, false);
    assert.deepEqual(calls, []);
  });
});

describe("company job names", () => {
  it("are stored the way jobs.company_key spells them", async () => {
    let saved: string[] = [];
    const store: QuestionAdminStore = {
      insertAudit: async () => ({ kind: "ok", value: null }),
      saveQuestion: async () => ({ kind: "ok", value: { id: "x" } }),
      setReviewed: async () => ({ kind: "ok", value: true }),
      saveCompany: async (input) => ((saved = input.jobKeys), { kind: "ok", value: null }),
    };
    const result = await handleQuestionAdminAction({ store }, { id: "admin", role: "admin" }, {
      action: "save_company",
      slug: "monday",
      name: "Monday.com",
      jobKeys: ["Monday.com", "monday com"],
    });
    assert.equal(result.ok, true);
    assert.deepEqual(saved, ["monday com"]);
  });
});
