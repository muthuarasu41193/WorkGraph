import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MatchStoreError, createSupabaseMatchStore } from "../store.ts";
import { SCORER_VERSION, type ExtractedItem, type MatchBreakdown } from "../types.ts";
import { resumeFixture } from "./fixtures.ts";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const DOC = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

type Query = {
  table: string;
  op: "select" | "insert" | "upsert";
  filters: Array<[string, unknown]>;
  payload?: Record<string, unknown>;
  conflict?: string;
};
type Reply = { data: unknown; error: { code?: string; message?: string } | null };

function fakeClient(respond: (query: Query) => Reply) {
  const queries: Query[] = [];
  const client = {
    from(table: string) {
      const q: Query = { table, op: "select", filters: [] };
      queries.push(q);
      const builder = {
        select() {
          return builder;
        },
        insert(payload: Record<string, unknown>) {
          q.op = "insert";
          q.payload = payload;
          return builder;
        },
        upsert(payload: Record<string, unknown>, options: { onConflict?: string }) {
          q.op = "upsert";
          q.payload = payload;
          q.conflict = options.onConflict;
          return builder;
        },
        eq(column: string, value: unknown) {
          q.filters.push([column, value]);
          return builder;
        },
        maybeSingle: () => Promise.resolve(respond(q)),
        then: (resolve: (value: Reply) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(respond(q)).then(resolve, reject),
      };
      return builder;
    },
  };
  return { client: client as never, queries };
}

const ITEMS: ExtractedItem[] = [{ id: "i1", group: "skill", importance: "must", text: "SQL", keywords: ["sql"] }];

const BREAKDOWN: MatchBreakdown = {
  score: 75,
  label: "Good fit",
  covered: 1,
  total: 1,
  biggestGap: null,
  groups: { skill: { score: 75, items: 1 } },
  items: [{ ...ITEMS[0], level: "shown", evidence: ["b-sql"] }],
};

function filterValue(query: Query, column: string): unknown {
  return query.filters.find(([name]) => name === column)?.[1];
}

describe("match store", () => {
  it("filters every user-table read on the user id", async () => {
    const { client, queries } = fakeClient(() => ({ data: null, error: null }));
    const store = createSupabaseMatchStore(client);
    await store.loadResume(ME, DOC);
    await store.getReport(ME, "rh", "qh");
    assert.equal(queries.length, 2);
    for (const query of queries) assert.equal(filterValue(query, "user_id"), ME, query.table);
  });

  it("loadResume returns null for another user's document id", async () => {
    const { client } = fakeClient((query) => ({
      data: filterValue(query, "user_id") === OTHER ? { content: resumeFixture(), target_job_text: null } : null,
      error: null,
    }));
    assert.equal(await createSupabaseMatchStore(client).loadResume(ME, DOC), null);
  });

  it("loadResume returns the parsed document", async () => {
    const { client } = fakeClient(() => ({
      data: { content: resumeFixture(), target_job_text: "post" },
      error: null,
    }));
    const loaded = await createSupabaseMatchStore(client).loadResume(ME, DOC);
    assert.equal(loaded?.doc.header.name, "Asha Rao");
    assert.equal(loaded?.targetJobText, "post");
  });

  it("loadResume returns null when the stored content is not a resume document", async () => {
    const { client } = fakeClient(() => ({ data: { content: { nope: true }, target_job_text: null }, error: null }));
    assert.equal(await createSupabaseMatchStore(client).loadResume(ME, DOC), null);
  });

  it("getReport returns null on a miss and the stored breakdown on a hit, keyed by scorer version", async () => {
    const miss = fakeClient(() => ({ data: null, error: null }));
    assert.equal(await createSupabaseMatchStore(miss.client).getReport(ME, "rh", "qh"), null);

    const hit = fakeClient(() => ({ data: { breakdown: BREAKDOWN }, error: null }));
    const report = await createSupabaseMatchStore(hit.client).getReport(ME, "rh", "qh");
    assert.equal(report?.breakdown.score, 75);
    const query = hit.queries[0];
    assert.equal(filterValue(query, "resume_hash"), "rh");
    assert.equal(filterValue(query, "requirement_hash"), "qh");
    assert.equal(filterValue(query, "scorer_version"), SCORER_VERSION);
  });

  it("putReport inserts with the session user id and the code-computed score", async () => {
    const { client, queries } = fakeClient(() => ({ data: null, error: null }));
    const outcome = await createSupabaseMatchStore(client).putReport(ME, {
      resumeDocumentId: DOC,
      jobId: "job-1",
      requirementHash: "qh",
      resumeHash: "rh",
      breakdown: BREAKDOWN,
    });
    assert.equal(outcome, "saved");
    const payload = queries[0].payload ?? {};
    assert.equal(payload.user_id, ME);
    assert.equal(payload.score, 75);
    assert.equal(payload.scorer_version, SCORER_VERSION);
    assert.equal(payload.job_id, "job-1");
  });

  it("putReport returns exists on a unique violation", async () => {
    const { client } = fakeClient(() => ({ data: null, error: { code: "23505" } }));
    const outcome = await createSupabaseMatchStore(client).putReport(ME, {
      resumeDocumentId: DOC,
      jobId: null,
      requirementHash: "qh",
      resumeHash: "rh",
      breakdown: BREAKDOWN,
    });
    assert.equal(outcome, "exists");
  });

  it("getRequirementSet returns items only for the same prompt version", async () => {
    const { client } = fakeClient(() => ({ data: { items: ITEMS, prompt_version: "old" }, error: null }));
    const store = createSupabaseMatchStore(client);
    assert.equal(await store.getRequirementSet("h", "new"), null);
    assert.deepEqual(await store.getRequirementSet("h", "old"), ITEMS);
  });

  it("getRequirementSet returns null for stored items that no longer match the schema", async () => {
    const { client } = fakeClient(() => ({ data: { items: [{ id: "x" }], prompt_version: "v" }, error: null }));
    assert.equal(await createSupabaseMatchStore(client).getRequirementSet("h", "v"), null);
  });

  it("putRequirementSet upserts by hash and carries no user data", async () => {
    const { client, queries } = fakeClient(() => ({ data: null, error: null }));
    await createSupabaseMatchStore(client).putRequirementSet("h", ITEMS, "model-x", "v1");
    const query = queries[0];
    assert.equal(query.table, "job_requirement_sets");
    assert.equal(query.op, "upsert");
    assert.equal(query.conflict, "content_hash");
    assert.deepEqual(Object.keys(query.payload ?? {}).sort(), ["content_hash", "items", "model", "prompt_version"]);
  });

  it("wraps an unexpected database error without its message", async () => {
    const { client } = fakeClient(() => ({ data: null, error: { code: "XX000", message: "secret asha@example.com" } }));
    await assert.rejects(
      () => createSupabaseMatchStore(client).getReport(ME, "rh", "qh"),
      (error: unknown) => error instanceof MatchStoreError && !String(error.message).includes("asha"),
    );
  });
});
