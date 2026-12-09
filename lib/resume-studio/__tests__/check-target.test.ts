import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { loadDocumentToCheck } from "../check-target.ts";
import type { Profile } from "../../types.ts";
import { emptyResumeDocument } from "../schema.ts";
import type { ResumeDocumentStore, StoredResumeDocument } from "../store.ts";
import { ResumeStoreError } from "../store.ts";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const MY_DOC = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_DOC = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type Row = StoredResumeDocument & { userId: string };

function row(userId: string, id: string, isBase = true): Row {
  return {
    userId,
    id,
    title: "Base resume",
    isBase,
    templateId: "plain",
    version: 1,
    updatedAt: "2026-12-06T10:00:00.000Z",
    targetJobTitle: null,
    targetCompany: null,
    content: emptyResumeDocument(),
  };
}

function fakeStore(initial: Row[], fail?: Error) {
  let rows = [...initial];
  const check = () => {
    if (fail) throw fail;
  };
  const store: ResumeDocumentStore = {
    async list() {
      check();
      return [];
    },
    async get(userId, id) {
      check();
      return rows.find((r) => r.userId === userId && r.id === id) ?? null;
    },
    async findBase(userId) {
      check();
      return rows.find((r) => r.userId === userId && r.isBase) ?? null;
    },
    async insertBase(userId, input) {
      check();
      const created = { ...row(userId, crypto.randomUUID()), title: input.title, content: input.content };
      rows = [...rows, created];
      return created;
    },
    async save() {
      return { kind: "missing" };
    },
  };
  return { store, rows: () => rows };
}

const profile = { full_name: "Ravi Menon", email: "ravi@example.test", skills: [], education: [], work_experience: [], certifications: [] } as unknown as Profile;
const loadSeedSources = async () => ({ snapshot: {}, profile });

async function quietly<T>(run: () => Promise<T>): Promise<T> {
  const original = console.error;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = original;
  }
}

describe("loadDocumentToCheck", () => {
  it("no doc param loads the base resume and creates it if absent", async () => {
    const { store, rows } = fakeStore([]);
    const result = await loadDocumentToCheck({ userId: ME, store, loadSeedSources, doc: undefined });
    assert.equal(result.kind, "ok");
    assert.ok(result.kind === "ok" && result.document.isBase);
    assert.equal(rows().filter((r) => r.userId === ME).length, 1);
  });

  it("a doc param loads that document when the user owns it", async () => {
    const { store } = fakeStore([row(ME, MY_DOC, false)]);
    const result = await loadDocumentToCheck({ userId: ME, store, loadSeedSources, doc: MY_DOC });
    assert.ok(result.kind === "ok" && result.document.id === MY_DOC);
  });

  it("a doc id owned by another user is not_found", async () => {
    const { store } = fakeStore([row(OTHER, OTHER_DOC)]);
    const result = await loadDocumentToCheck({ userId: ME, store, loadSeedSources, doc: OTHER_DOC });
    assert.deepEqual(result, { kind: "not_found" });
  });

  it("a malformed or empty id is not_found", async () => {
    const { store } = fakeStore([]);
    assert.deepEqual(await loadDocumentToCheck({ userId: ME, store, loadSeedSources, doc: "not-a-uuid" }), { kind: "not_found" });
    assert.deepEqual(await loadDocumentToCheck({ userId: ME, store, loadSeedSources, doc: "" }), { kind: "not_found" });
  });

  it("no user is unavailable", async () => {
    const { store } = fakeStore([]);
    assert.deepEqual(await loadDocumentToCheck({ userId: null, store, loadSeedSources, doc: undefined }), { kind: "unavailable" });
  });

  it("a store failure is unavailable", async () => {
    const { store } = fakeStore([], new ResumeStoreError("failed"));
    const result = await quietly(() => loadDocumentToCheck({ userId: ME, store, loadSeedSources, doc: MY_DOC }));
    assert.deepEqual(result, { kind: "unavailable" });
  });
});
