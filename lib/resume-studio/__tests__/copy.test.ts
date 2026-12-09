import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_COPIES, handleCreateCopy, type CopyJobResult } from "../copy-handler.ts";
import type { ResumeCopyStore } from "../copies.ts";
import { emptyResumeDocument, type ResumeDocument } from "../schema.ts";
import type { ResumeDocumentStore, StoredResumeDocument } from "../store.ts";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

type Row = StoredResumeDocument & { userId: string; targetText: string | null };

function baseContent(): ResumeDocument {
  const doc = emptyResumeDocument();
  doc.header.name = "Zoe Carter";
  doc.sections = [
    {
      id: "s1",
      type: "experience",
      title: "Experience",
      hidden: false,
      items: [
        { id: "i1", heading: "Manager", subheading: "Northwind", start: "2021", end: "", current: true, bullets: [{ id: "b1", text: "Cut close from 9 days to 4." }], tags: [] },
      ],
    },
  ];
  return doc;
}

function summary(id: string, over: Partial<StoredResumeDocument> = {}): StoredResumeDocument {
  return {
    id,
    title: "Base resume",
    isBase: true,
    templateId: "plain",
    version: 1,
    updatedAt: "2026-12-09T10:00:00.000Z",
    targetJobTitle: null,
    targetCompany: null,
    targetJobId: null,
    content: baseContent(),
    ...over,
  };
}

function stores(initial: Row[] = []) {
  const rows = [...initial];
  let next = 1;
  const store: ResumeDocumentStore = {
    async list() {
      return [];
    },
    async get(userId, id) {
      return rows.find((r) => r.userId === userId && r.id === id) ?? null;
    },
    async findBase(userId) {
      return rows.find((r) => r.userId === userId && r.isBase) ?? null;
    },
    async insertBase(userId, input) {
      const row: Row = { ...summary(`base-${next++}`, { content: input.content }), userId, targetText: null };
      rows.push(row);
      return row;
    },
    async save() {
      return { kind: "missing" };
    },
  };
  const copies: ResumeCopyStore & { insertCalls: number } = {
    insertCalls: 0,
    async findByTarget(userId, jobId) {
      return rows.find((r) => r.userId === userId && r.targetJobId === jobId) ?? null;
    },
    async countCopies(userId) {
      return rows.filter((r) => r.userId === userId && !r.isBase).length;
    },
    async insertCopy(userId, input) {
      this.insertCalls += 1;
      if (rows.some((r) => r.userId === userId && r.targetJobId === input.target.jobId)) return "exists";
      const row: Row = {
        ...summary(`copy-${next++}`, {
          title: input.title,
          isBase: false,
          templateId: input.templateId,
          targetJobTitle: input.target.title,
          targetCompany: input.target.company,
          targetJobId: input.target.jobId,
          content: input.content,
        }),
        userId,
        targetText: input.target.text,
      };
      rows.push(row);
      return row;
    },
  };
  return { rows, store, copies };
}

const job: CopyJobResult = { ok: true, jobId: "ext-1", title: "Backend Engineer", company: "Acme", description: "Requirements: Python" };
const loadSeedSources = async () => ({ snapshot: undefined, profile: null });

function call(s: ReturnType<typeof stores>, over: Partial<Parameters<typeof handleCreateCopy>[0]> = {}) {
  return handleCreateCopy({
    userId: ME,
    store: s.store,
    copies: s.copies,
    loadSeedSources,
    loadJob: async () => job,
    body: { jobId: "ext-1" },
    ...over,
  });
}

describe("handleCreateCopy", () => {
  it("creates a copy from the base resume with the job filled in", async () => {
    const s = stores([{ ...summary("base-0"), userId: ME, targetText: null }]);
    const result = await call(s);
    assert.equal(result.status, 200);
    const doc = result.body.document as StoredResumeDocument;
    assert.equal(doc.isBase, false);
    assert.equal(doc.title, "Resume for Acme");
    assert.equal(doc.targetJobId, "ext-1");
    assert.equal(doc.targetJobTitle, "Backend Engineer");
    assert.deepEqual(doc.content, baseContent());
    assert.equal(s.rows.find((r) => r.id === doc.id)?.targetText, "Requirements: Python");
  });

  it("returns the same copy the second time", async () => {
    const s = stores([{ ...summary("base-0"), userId: ME, targetText: null }]);
    const first = await call(s);
    const second = await call(s);
    assert.equal((second.body.document as StoredResumeDocument).id, (first.body.document as StoredResumeDocument).id);
    assert.equal(s.copies.insertCalls, 1);
  });

  it("makes the base resume first when there is none", async () => {
    const s = stores();
    const result = await call(s);
    assert.equal(result.status, 200);
    assert.equal(s.rows.filter((r) => r.isBase).length, 1);
  });

  it("returns the winner when another request inserted the copy first", async () => {
    const s = stores([{ ...summary("base-0"), userId: ME, targetText: null }]);
    const racing: ResumeCopyStore = {
      ...s.copies,
      findByTarget: (() => {
        let calls = 0;
        return async (userId: string, jobId: string) => {
          calls += 1;
          if (calls === 1) return null;
          return {
            ...summary("winner", { isBase: false, targetJobId: jobId }),
            userId,
          } as StoredResumeDocument;
        };
      })(),
      insertCopy: async () => "exists",
    };
    const result = await call(s, { copies: racing });
    assert.equal(result.status, 200);
    assert.equal((result.body.document as StoredResumeDocument).id, "winner");
  });

  it("answers 404 for a job that is not in the index", async () => {
    const s = stores();
    const result = await call(s, { loadJob: async () => ({ ok: false, status: 404, error: "Job not found." }) });
    assert.equal(result.status, 404);
    assert.equal(s.rows.length, 0);
  });

  it("refuses a signed-out caller before reading anything", async () => {
    const s = stores();
    const result = await call(s, { userId: null });
    assert.equal(result.status, 401);
    assert.equal(s.rows.length, 0);
  });

  it("refuses a body with extra keys or a missing job id", async () => {
    const s = stores();
    assert.equal((await call(s, { body: { jobId: "ext-1", userId: OTHER } })).status, 400);
    assert.equal((await call(s, { body: {} })).status, 400);
    assert.equal(s.rows.length, 0);
  });

  it("does not hand one user another user's copy", async () => {
    const s = stores([
      { ...summary("base-0"), userId: ME, targetText: null },
      { ...summary("theirs", { isBase: false, targetJobId: "ext-1" }), userId: OTHER, targetText: null },
    ]);
    const result = await call(s);
    assert.notEqual((result.body.document as StoredResumeDocument).id, "theirs");
  });

  it("stops at the copy cap", async () => {
    const full: Row[] = Array.from({ length: MAX_COPIES }, (_, i) => ({
      ...summary(`c${i}`, { isBase: false, targetJobId: `job-${i}` }),
      userId: ME,
      targetText: null,
    }));
    const s = stores([{ ...summary("base-0"), userId: ME, targetText: null }, ...full]);
    const result = await call(s);
    assert.equal(result.status, 409);
    assert.equal(s.copies.insertCalls, 0);
  });

  it("keeps the base resume unchanged", async () => {
    const s = stores([{ ...summary("base-0"), userId: ME, targetText: null }]);
    await call(s);
    assert.deepEqual(s.rows.find((r) => r.id === "base-0")?.content, baseContent());
  });

  it("caps the stored job text at 20,000 characters", async () => {
    const s = stores([{ ...summary("base-0"), userId: ME, targetText: null }]);
    await call(s, { loadJob: async () => ({ ...job, description: "x".repeat(30_000) }) });
    const copy = s.rows.find((r) => !r.isBase);
    assert.equal(copy?.targetText?.length, 20_000);
  });
});
