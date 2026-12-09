import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MAX_IMPORT_JOBS,
  handleImportSaved,
  handleListSaved,
  handleSaveJob,
  handleUnsaveJob,
  importSavedJobs,
} from "@/lib/saved-jobs/handlers";
import type { SavedJob, SavedJobsStore } from "@/lib/saved-jobs/store";

type Row = { userId: string; job: SavedJob; status: "saved" | "applied" };

/** In-memory store with the same rules as the table: one row per user and job. */
function memoryStore(catalog: SavedJob[], rows: Row[] = []): SavedJobsStore & { rows: Row[]; findCalls: string[][] } {
  const state = { rows, findCalls: [] as string[][] };
  const has = (userId: string, jobId: string) => state.rows.some((r) => r.userId === userId && r.job.jobId === jobId);
  return {
    rows: state.rows,
    findCalls: state.findCalls,
    async listIds(userId) {
      return state.rows.filter((r) => r.userId === userId).map((r) => r.job.jobId);
    },
    async findJobs(jobIds) {
      state.findCalls.push(jobIds);
      return catalog.filter((job) => jobIds.includes(job.jobId));
    },
    async save(userId, job) {
      if (has(userId, job.jobId)) return "exists";
      state.rows.push({ userId, job, status: "saved" });
      return "created";
    },
    async saveMany(userId, jobs) {
      let created = 0;
      for (const job of jobs) if ((await this.save(userId, job)) === "created") created += 1;
      return created;
    },
    async unsave(userId, jobId) {
      const at = state.rows.findIndex((r) => r.userId === userId && r.job.jobId === jobId && r.status === "saved");
      if (at === -1) return false;
      state.rows.splice(at, 1);
      return true;
    },
  };
}

const job = (jobId: string): SavedJob => ({ jobId, company: `Co ${jobId}`, role: `Role ${jobId}`, jobUrl: null });
const catalog = [job("a"), job("b"), job("c")];

describe("importSavedJobs", () => {
  it("saves known jobs, skips unknown ones and reports counts", async () => {
    const store = memoryStore(catalog);
    const result = await importSavedJobs(store, "u1", ["a", "b", "gone"]);
    assert.deepEqual(result, { imported: 2, alreadySaved: 0, skipped: 1 });
    assert.equal(store.rows.length, 2);
  });

  it("is safe to run twice: the second run adds nothing", async () => {
    const store = memoryStore(catalog);
    await importSavedJobs(store, "u1", ["a", "b", "gone"]);
    const again = await importSavedJobs(store, "u1", ["a", "b", "gone"]);
    assert.deepEqual(again, { imported: 0, alreadySaved: 2, skipped: 1 });
    assert.equal(store.rows.length, 2);
  });

  it("looks the jobs up once, not once per id", async () => {
    const store = memoryStore(catalog);
    await importSavedJobs(store, "u1", ["a", "b", "c"]);
    assert.equal(store.findCalls.length, 1);
  });

  it("ignores duplicates and non-string entries", async () => {
    const store = memoryStore(catalog);
    const result = await importSavedJobs(store, "u1", ["a", "a", 7, null, "  ", "b"]);
    assert.equal(result.imported, 2);
  });

  it("makes no lookup when everything is already saved", async () => {
    const store = memoryStore(catalog, [{ userId: "u1", job: job("a"), status: "saved" }]);
    const result = await importSavedJobs(store, "u1", ["a"]);
    assert.deepEqual(result, { imported: 0, alreadySaved: 1, skipped: 0 });
    assert.equal(store.findCalls.length, 0);
  });

  it("two imports at once end with one row per job", async () => {
    const store = memoryStore(catalog);
    await Promise.all([importSavedJobs(store, "u1", ["a", "b"]), importSavedJobs(store, "u1", ["a", "b"])]);
    assert.equal(store.rows.length, 2);
  });
});

describe("saved jobs handlers", () => {
  it("refuse a signed-out caller before touching the store", async () => {
    const store = memoryStore(catalog);
    assert.equal((await handleListSaved({ userId: null, store })).status, 401);
    assert.equal((await handleSaveJob({ userId: null, store, body: { jobId: "a" } })).status, 401);
    assert.equal((await handleUnsaveJob({ userId: null, store, body: { jobId: "a" } })).status, 401);
    assert.equal((await handleImportSaved({ userId: null, store, body: { jobIds: ["a"] } })).status, 401);
    assert.equal(store.rows.length, 0);
  });

  it("say unavailable when there is no store", async () => {
    assert.equal((await handleListSaved({ userId: "u1", store: null })).status, 503);
  });

  it("save a known job and 404 an unknown one", async () => {
    const store = memoryStore(catalog);
    const saved = await handleSaveJob({ userId: "u1", store, body: { jobId: "a" } });
    assert.equal(saved.status, 200);
    assert.equal(store.rows.length, 1);
    const missing = await handleSaveJob({ userId: "u1", store, body: { jobId: "nope" } });
    assert.equal(missing.status, 404);
  });

  it("refuse a body with extra keys, such as a client user id", async () => {
    const store = memoryStore(catalog);
    const result = await handleSaveJob({ userId: "u1", store, body: { jobId: "a", userId: "u2" } });
    assert.equal(result.status, 400);
    assert.equal(store.rows.length, 0);
  });

  it("refuse an import over the cap or with non-string ids", async () => {
    const store = memoryStore(catalog);
    const tooMany = Array.from({ length: MAX_IMPORT_JOBS + 1 }, (_, i) => `j${i}`);
    assert.equal((await handleImportSaved({ userId: "u1", store, body: { jobIds: tooMany } })).status, 400);
    assert.equal((await handleImportSaved({ userId: "u1", store, body: { jobIds: [1, 2] } })).status, 400);
    assert.equal((await handleImportSaved({ userId: "u1", store, body: { jobIds: "a" } })).status, 400);
  });

  it("keep one user's list away from another's", async () => {
    const store = memoryStore(catalog);
    await handleSaveJob({ userId: "u1", store, body: { jobId: "a" } });
    const other = await handleListSaved({ userId: "u2", store });
    assert.deepEqual(other.body.jobIds, []);
    const removed = await handleUnsaveJob({ userId: "u2", store, body: { jobId: "a" } });
    assert.equal(removed.body.removed, false);
    assert.equal(store.rows.length, 1);
  });

  it("unsave removes a saved row and leaves a tracked one alone", async () => {
    const store = memoryStore(catalog, [
      { userId: "u1", job: job("a"), status: "saved" },
      { userId: "u1", job: job("b"), status: "applied" },
    ]);
    assert.equal((await handleUnsaveJob({ userId: "u1", store, body: { jobId: "a" } })).body.removed, true);
    const kept = await handleUnsaveJob({ userId: "u1", store, body: { jobId: "b" } });
    assert.equal(kept.body.removed, false);
    assert.equal(store.rows.length, 1);
  });
});
