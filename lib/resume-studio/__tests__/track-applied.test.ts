import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { trackApplied } from "../track-applied.ts";

type Call = { url: string; method: string; body: Record<string, unknown> | null };

/** A tiny fake of the applications API: a list endpoint, create and patch. */
function fakeApi(rows: { id: string; job_id: string | null; status: string; resume_document_id: string | null }[], failList = false) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({ url, method, body });
    if (method === "GET") {
      return failList
        ? new Response("{}", { status: 500 })
        : new Response(JSON.stringify({ ok: true, applications: rows }), { status: 200 });
    }
    if (method === "POST") {
      rows.push({ id: "new", job_id: String(body?.job_id ?? ""), status: String(body?.status), resume_document_id: (body?.resume_document_id as string) ?? null });
      return new Response("{}", { status: 201 });
    }
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

const input = { jobId: "ext-1", company: "Acme", role: "Engineer", jobUrl: null, documentId: "doc-1" };

describe("trackApplied", () => {
  it("creates one applied row, linked to the job and the resume copy, when there is none", async () => {
    const api = fakeApi([]);
    assert.equal(await trackApplied(api.fetchFn, input), "created");
    const post = api.calls.find((c) => c.method === "POST");
    assert.equal(post?.body?.status, "applied");
    assert.equal(post?.body?.job_id, "ext-1");
    assert.equal(post?.body?.resume_document_id, "doc-1");
  });

  it("a second click does not create another row", async () => {
    const api = fakeApi([]);
    await trackApplied(api.fetchFn, input);
    const second = await trackApplied(api.fetchFn, input);
    assert.equal(second, "linked");
    assert.equal(api.calls.filter((c) => c.method === "POST").length, 1);
  });

  it("moves a saved row to applied instead of adding a second row", async () => {
    const api = fakeApi([{ id: "row-1", job_id: "ext-1", status: "saved", resume_document_id: null }]);
    assert.equal(await trackApplied(api.fetchFn, input), "moved");
    const patch = api.calls.find((c) => c.method === "PATCH");
    assert.equal(patch?.url, "/api/applications/row-1");
    assert.deepEqual(patch?.body, { status: "applied", resume_document_id: "doc-1" });
    assert.equal(api.calls.some((c) => c.method === "POST"), false);
  });

  it("keeps the stage of a job that is further along and only links the resume", async () => {
    const api = fakeApi([{ id: "row-1", job_id: "ext-1", status: "interview", resume_document_id: null }]);
    assert.equal(await trackApplied(api.fetchFn, input), "linked");
    assert.deepEqual(api.calls.find((c) => c.method === "PATCH")?.body, { resume_document_id: "doc-1" });
  });

  it("makes no write when the row is already applied and linked", async () => {
    const api = fakeApi([{ id: "row-1", job_id: "ext-1", status: "applied", resume_document_id: "doc-1" }]);
    assert.equal(await trackApplied(api.fetchFn, input), "linked");
    assert.equal(api.calls.length, 1);
  });

  it("works without a resume copy (applying straight from the job page)", async () => {
    const api = fakeApi([]);
    await trackApplied(api.fetchFn, { ...input, documentId: null });
    assert.equal(api.calls.find((c) => c.method === "POST")?.body?.resume_document_id, null);
  });

  it("reports failure when the list cannot be read, and writes nothing", async () => {
    const api = fakeApi([], true);
    assert.equal(await trackApplied(api.fetchFn, input), "failed");
    assert.equal(api.calls.length, 1);
  });

  it("reports failure when the network throws", async () => {
    const fetchFn = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    assert.equal(await trackApplied(fetchFn, input), "failed");
  });
});
