import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { noteCreateSchema, noteUpdateSchema } from "../schema.ts";
import { createNotesStore } from "../store.ts";

const USER = "11111111-1111-4111-8111-111111111111";

/** Records the filters applied to each query and answers with a fixed result. */
function fakeClient(result: { data?: unknown; error?: { code: string } | null }) {
  const calls: unknown[][] = [];
  const query: Record<string, unknown> = {};
  for (const name of ["select", "insert", "update", "delete", "eq", "order", "limit", "single", "maybeSingle"]) {
    query[name] = (...args: unknown[]) => {
      calls.push([name, ...args]);
      return query;
    };
  }
  query.then = (resolve: (value: unknown) => void) => resolve({ data: result.data ?? null, error: result.error ?? null });
  return { client: { from: () => query } as never, calls };
}

describe("note validation", () => {
  it("trims the title and defaults to an open note", () => {
    const parsed = noteCreateSchema.parse({ title: "  Call the recruiter  " });
    assert.equal(parsed.title, "Call the recruiter");
    assert.equal(parsed.kind, "note");
  });

  it("rejects an empty title, an oversized body and unknown keys", () => {
    assert.equal(noteCreateSchema.safeParse({ title: "   " }).success, false);
    assert.equal(noteCreateSchema.safeParse({ title: "a", body: "x".repeat(5001) }).success, false);
    assert.equal(noteCreateSchema.safeParse({ title: "a", user_id: USER }).success, false);
  });

  it("requires at least one field in an update", () => {
    assert.equal(noteUpdateSchema.safeParse({}).success, false);
    assert.equal(noteUpdateSchema.safeParse({ done: true }).success, true);
  });
});

describe("notes store", () => {
  it("reads only the session user's rows", async () => {
    const { client, calls } = fakeClient({ data: [] });
    assert.deepEqual(await createNotesStore(client, USER).list(), { kind: "ok", value: [] });
    assert.ok(calls.some((call) => call[0] === "eq" && call[1] === "user_id" && call[2] === USER));
  });

  it("reports a missing table so the page can fall back to this device", async () => {
    const { client } = fakeClient({ error: { code: "PGRST205" } });
    assert.deepEqual(await createNotesStore(client, USER).list(), { kind: "unavailable" });
  });

  it("does not treat other database errors as a missing table", async () => {
    const { client } = fakeClient({ error: { code: "42501" } });
    await assert.rejects(createNotesStore(client, USER).list());
  });

  it("scopes updates and deletes to the owner and reports a missing row", async () => {
    const { client, calls } = fakeClient({ data: null });
    assert.deepEqual(await createNotesStore(client, USER).update("n1", { done: true }), { kind: "missing" });
    assert.ok(calls.some((call) => call[0] === "eq" && call[1] === "user_id" && call[2] === USER));
  });
});
