import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emptyResumeDocument } from "../schema.ts";
import {
  ResumeStoreError,
  createSupabaseResumeDocumentStore,
  readLatestParsedSnapshot,
} from "../store.ts";

const ME = "11111111-1111-4111-8111-111111111111";
const DOC = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

type Query = {
  table: string;
  op: "select" | "insert" | "update";
  filters: Array<[string, unknown]>;
  payload?: Record<string, unknown>;
  columns?: string;
  order?: [string, unknown];
  limit?: number;
};
type Reply = { data: unknown; error: { code?: string; message?: string } | null };

function fakeClient(respond: (query: Query) => Reply) {
  const queries: Query[] = [];
  const client = {
    from(table: string) {
      const q: Query = { table, op: "select", filters: [] };
      queries.push(q);
      const builder = {
        select(columns: string) {
          q.columns = columns;
          return builder;
        },
        insert(payload: Record<string, unknown>) {
          q.op = "insert";
          q.payload = payload;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          q.op = "update";
          q.payload = payload;
          return builder;
        },
        eq(column: string, value: unknown) {
          q.filters.push([column, value]);
          return builder;
        },
        order(column: string, options: unknown) {
          q.order = [column, options];
          return builder;
        },
        limit(count: number) {
          q.limit = count;
          return builder;
        },
        maybeSingle: () => Promise.resolve(respond(q)),
        single: () => Promise.resolve(respond(q)),
        then: (resolve: (value: Reply) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(respond(q)).then(resolve, reject),
      };
      return builder;
    },
  };
  return { client: client as never, queries };
}

function dbRow(overrides: Record<string, unknown> = {}) {
  return {
    id: DOC,
    title: "Base resume",
    is_base: true,
    template_id: "plain",
    version: 2,
    updated_at: "2026-12-06T10:00:00.000Z",
    target_job_title: null,
    target_company: null,
    content: emptyResumeDocument(),
    ...overrides,
  };
}

const has = (query: Query, column: string, value: unknown) =>
  query.filters.some(([c, v]) => c === column && v === value);

describe("resume document store", () => {
  it("list is scoped to the user, newest first, and does not read content", async () => {
    const { client, queries } = fakeClient(() => ({ data: [dbRow()], error: null }));
    const list = await createSupabaseResumeDocumentStore(client).list(ME);
    assert.equal(list.length, 1);
    assert.equal(list[0].templateId, "plain");
    assert.equal(list[0].isBase, true);
    assert.equal("content" in list[0], false);
    assert.equal(has(queries[0], "user_id", ME), true);
    assert.deepEqual(queries[0].order?.[0], "updated_at");
    assert.equal(queries[0].columns?.includes("content"), false);
  });

  it("get filters on both the user and the id, and maps the row", async () => {
    const { client, queries } = fakeClient(() => ({ data: dbRow(), error: null }));
    const found = await createSupabaseResumeDocumentStore(client).get(ME, DOC);
    assert.equal(found?.id, DOC);
    assert.equal(found?.version, 2);
    assert.equal(found?.content.schemaVersion, 1);
    assert.equal(has(queries[0], "user_id", ME), true);
    assert.equal(has(queries[0], "id", DOC), true);
  });

  it("get returns null when no row matches", async () => {
    const { client } = fakeClient(() => ({ data: null, error: null }));
    assert.equal(await createSupabaseResumeDocumentStore(client).get(ME, DOC), null);
  });

  it("get fails with a generic error when the stored content is not a valid document", async () => {
    const { client } = fakeClient(() => ({ data: dbRow({ content: { schemaVersion: 2 } }), error: null }));
    await assert.rejects(
      () => createSupabaseResumeDocumentStore(client).get(ME, DOC),
      (error: unknown) => error instanceof ResumeStoreError && error.code === "failed",
    );
  });

  it("findBase filters on the user and is_base", async () => {
    const { client, queries } = fakeClient(() => ({ data: dbRow(), error: null }));
    await createSupabaseResumeDocumentStore(client).findBase(ME);
    assert.equal(has(queries[0], "user_id", ME), true);
    assert.equal(has(queries[0], "is_base", true), true);
  });

  it("insertBase writes the user id from the caller as the base and maps a duplicate to exists", async () => {
    const content = emptyResumeDocument();
    const ok = fakeClient(() => ({ data: dbRow(), error: null }));
    const created = await createSupabaseResumeDocumentStore(ok.client).insertBase(ME, { title: "Base resume", content });
    assert.notEqual(created, "exists");
    assert.equal(ok.queries[0].op, "insert");
    assert.equal(ok.queries[0].payload?.user_id, ME);
    assert.equal(ok.queries[0].payload?.is_base, true);
    assert.equal(ok.queries[0].payload?.title, "Base resume");

    const dup = fakeClient(() => ({ data: null, error: { code: "23505", message: "duplicate key" } }));
    assert.equal(await createSupabaseResumeDocumentStore(dup.client).insertBase(ME, { title: "t", content }), "exists");
  });

  it("save updates only the caller's row at the expected version and bumps it by one", async () => {
    const { client, queries } = fakeClient(() => ({ data: [dbRow({ version: 3 })], error: null }));
    const result = await createSupabaseResumeDocumentStore(client).save(ME, DOC, {
      expectedVersion: 2,
      title: "New title",
      templateId: "compact",
      content: emptyResumeDocument(),
    });
    assert.equal(result.kind, "saved");
    const update = queries[0];
    assert.equal(update.op, "update");
    assert.equal(has(update, "user_id", ME), true);
    assert.equal(has(update, "id", DOC), true);
    assert.equal(has(update, "version", 2), true);
    assert.equal(update.payload?.version, 3);
    assert.equal(update.payload?.title, "New title");
    assert.equal(update.payload?.template_id, "compact");
    assert.equal("user_id" in (update.payload ?? {}), false);
    assert.equal(typeof update.payload?.updated_at, "string");
  });

  it("save leaves out fields the caller did not send", async () => {
    const { client, queries } = fakeClient(() => ({ data: [dbRow()], error: null }));
    await createSupabaseResumeDocumentStore(client).save(ME, DOC, { expectedVersion: 2, title: "Only title" });
    assert.deepEqual(Object.keys(queries[0].payload ?? {}).sort(), ["title", "updated_at", "version"]);
  });

  it("save reports stale with the current version when the row exists at another version", async () => {
    const { client } = fakeClient((query) =>
      query.op === "update"
        ? { data: [], error: null }
        : { data: dbRow({ version: 5 }), error: null },
    );
    const result = await createSupabaseResumeDocumentStore(client).save(ME, DOC, { expectedVersion: 2, title: "x" });
    assert.deepEqual(result, { kind: "stale", currentVersion: 5 });
  });

  it("save reports missing when the caller has no such row", async () => {
    const { client, queries } = fakeClient((query) =>
      query.op === "update" ? { data: [], error: null } : { data: null, error: null },
    );
    const result = await createSupabaseResumeDocumentStore(client).save(ME, DOC, { expectedVersion: 2, title: "x" });
    assert.deepEqual(result, { kind: "missing" });
    assert.ok(queries.every((query) => has(query, "user_id", ME)));
  });

  it("a missing table is reported as unavailable on every method", async () => {
    const { client } = fakeClient(() => ({ data: null, error: { code: "42P01", message: "relation does not exist" } }));
    const store = createSupabaseResumeDocumentStore(client);
    const expectUnavailable = (error: unknown) => error instanceof ResumeStoreError && error.code === "unavailable";
    await assert.rejects(() => store.list(ME), expectUnavailable);
    await assert.rejects(() => store.get(ME, DOC), expectUnavailable);
    await assert.rejects(() => store.findBase(ME), expectUnavailable);
    await assert.rejects(() => store.insertBase(ME, { title: "t", content: emptyResumeDocument() }), expectUnavailable);
    await assert.rejects(() => store.save(ME, DOC, { expectedVersion: 1, title: "x" }), expectUnavailable);
  });

  it("any other database error carries no database text", async () => {
    const { client } = fakeClient(() => ({ data: null, error: { code: "XX000", message: "row for ravi@example.test failed" } }));
    await assert.rejects(
      () => createSupabaseResumeDocumentStore(client).list(ME),
      (error: unknown) =>
        error instanceof ResumeStoreError && error.code === "failed" && !error.message.includes("ravi@example.test"),
    );
  });
});

describe("latest parsed snapshot", () => {
  it("reads only the caller's newest snapshot", async () => {
    const { client, queries } = fakeClient(() => ({ data: { parsed_snapshot: { hello: "x" } }, error: null }));
    const snapshot = await readLatestParsedSnapshot(client, ME);
    assert.deepEqual(snapshot, { hello: "x" });
    assert.equal(queries[0].table, "resume_versions");
    assert.equal(has(queries[0], "user_id", ME), true);
    assert.equal(queries[0].columns, "parsed_snapshot");
    assert.equal(queries[0].order?.[0], "created_at");
    assert.equal(queries[0].limit, 1);
  });

  it("returns undefined when there is no row or the read fails", async () => {
    const none = fakeClient(() => ({ data: null, error: null }));
    assert.equal(await readLatestParsedSnapshot(none.client, ME), undefined);
    const failed = fakeClient(() => ({ data: null, error: { code: "XX000", message: "boom" } }));
    assert.equal(await readLatestParsedSnapshot(failed.client, ME), undefined);
  });
});
