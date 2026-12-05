import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveAdminMetricsAccess } from "../../metrics/admin";
import { loadInventoryRows } from "../load";

type Row = { id: number; source: string; external_id: string; title: string; location: string; posted_at: null };

const jobs = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    source: "greenhouse",
    external_id: `greenhouse:${i + 1}`,
    title: "Recruiter",
    location: "Pune",
    posted_at: null,
  }));

/** Minimal PostgREST stand-in: records the query and serves keyset pages. */
function fakeClient(all: Row[], options: { error?: boolean; serverCap?: number } = {}) {
  const seen = { selects: [] as string[], filters: [] as Array<[string, unknown]> };
  const client = {
    from() {
      let after = 0;
      let limit = Infinity;
      const query = {
        select(columns: string) {
          seen.selects.push(columns);
          return query;
        },
        eq(column: string, value: unknown) {
          seen.filters.push([column, value]);
          return query;
        },
        gt(_column: string, value: number) {
          after = value;
          return query;
        },
        order() {
          return query;
        },
        limit(value: number) {
          limit = value;
          return query;
        },
        then(resolve: (result: unknown) => void) {
          if (options.error) return resolve({ data: null, error: { message: "boom" } });
          const size = Math.min(limit, options.serverCap ?? Infinity);
          resolve({ data: all.filter((row) => row.id > after).slice(0, size), error: null });
        },
      };
      return query;
    },
  };
  return { client: client as never, seen };
}

describe("loadInventoryRows", () => {
  it("joins pages and returns only the inventory columns", async () => {
    const { client, seen } = fakeClient(jobs(3));
    const result = await loadInventoryRows(client, { pageSize: 2 });
    assert.equal(result.status, "ok");
    assert.equal(result.rows.length, 3);
    assert.deepEqual(Object.keys(result.rows[0]).sort(), ["external_id", "location", "posted_at", "source", "title"]);
    assert.ok(seen.selects.every((columns) => !columns.includes("description")));
    assert.deepEqual(seen.filters[0], ["is_community", false]);
  });

  it("does not stop early when the server returns fewer rows than asked", async () => {
    const { client } = fakeClient(jobs(5), { serverCap: 2 });
    const result = await loadInventoryRows(client, { pageSize: 1000 });
    assert.equal(result.rows.length, 5);
    assert.equal(result.status, "ok");
  });

  it("reports partial when the row ceiling is reached", async () => {
    const { client } = fakeClient(jobs(5));
    const result = await loadInventoryRows(client, { pageSize: 2, maxRows: 4 });
    assert.equal(result.status, "partial");
    assert.equal(result.rows.length, 4);
  });

  it("reports unavailable, not zeros, without a client or on a query error", async () => {
    assert.deepEqual(await loadInventoryRows(null), { status: "unavailable", rows: [] });
    const { client } = fakeClient(jobs(5), { error: true });
    assert.deepEqual(await loadInventoryRows(client), { status: "unavailable", rows: [] });
  });

  it("hides the page from non-admins", () => {
    process.env.ADMIN_EMAILS = "admin@example.test";
    assert.equal(resolveAdminMetricsAccess("someone@example.test"), "not_found");
    assert.equal(resolveAdminMetricsAccess(undefined), "not_found");
    delete process.env.ADMIN_EMAILS;
  });
});
