import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { browseSearchParams, PAGE_SIZE, parseBrowseParams, queryGuidePage } from "../browse";

type Call = [string, ...unknown[]];
type Reply = { data?: unknown[]; count?: number; error?: { code?: string; message: string } | null };

/** Records every builder call; each awaited query takes the next reply. */
function fakeDb(replies: Reply[] = []) {
  const queries: Call[][] = [];
  const db = {
    from(table: string) {
      const calls: Call[] = [["from", table]];
      queries.push(calls);
      const reply = replies.shift() ?? {};
      const builder: unknown = new Proxy(
        {},
        {
          get: (_target, name: string) =>
            name === "then"
              ? (resolve: (value: unknown) => void) =>
                  resolve({ data: reply.data ?? [], count: reply.count ?? 0, error: reply.error ?? null })
              : (...args: unknown[]) => {
                  calls.push([name, ...args]);
                  return builder;
                },
        },
      );
      return builder;
    },
  } as unknown as SupabaseClient;
  return { db, queries };
}

const has = (calls: Call[], ...expected: unknown[]) =>
  calls.some((call) => JSON.stringify(call.slice(0, expected.length)) === JSON.stringify(expected));

describe("guide listing query", () => {
  it("asks for one page of live guides and no paid column", async () => {
    const { db, queries } = fakeDb([{ data: [{ id: "a" }], count: 30 }]);
    const result = await queryGuidePage(db, {}, { page: 2 });
    const [calls] = queries as [Call[]];
    assert.ok(has(calls, "eq", "status", "published"));
    assert.ok(has(calls, "is", "removed_at", null));
    assert.ok(has(calls, "range", PAGE_SIZE, PAGE_SIZE * 2 - 1));
    assert.doesNotMatch(JSON.stringify(queries), /rounds_data|questions_html|tips_html|\*/);
    assert.deepEqual(result, { rows: [{ id: "a" }], total: 30 });
  });

  it("filters in the database by price, experience and location", async () => {
    const { db, queries } = fakeDb();
    await queryGuidePage(db, { price: "free", experience: "3-5", city: "Chennai" });
    const [calls] = queries as [Call[]];
    assert.ok(has(calls, "eq", "price_inr", 0));
    assert.ok(has(calls, "gte", "experience_years", 3));
    assert.ok(has(calls, "lte", "experience_years", 5));
    assert.ok(has(calls, "ilike", "city", "%Chennai%"));
    const paid = fakeDb();
    await queryGuidePage(paid.db, { price: "paid", experience: "10+" });
    assert.ok(has(paid.queries[0]!, "gt", "price_inr", 0));
    assert.ok(!paid.queries[0]!.some((call) => call[0] === "lte"));
  });

  it("treats typed wildcards and filter punctuation as text", async () => {
    const { db, queries } = fakeDb([{ data: [] }, { data: [] }]);
    await queryGuidePage(db, { q: 'a%_*),id.eq."x', company: "100%" });
    const or = queries[1]!.find((call) => call[0] === "or")![1] as string;
    assert.ok(or.startsWith('company.ilike."%a\\\\%\\\\_),id.eq.\\"x%",'), or);
    assert.ok(has(queries[1]!, "ilike", "company", "%100\\%%"));
  });

  it("matches part of a skill name", async () => {
    const skills = [
      { id: "11111111-1111-4111-8111-111111111111", skills: ["TypeScript"] },
      { id: "22222222-2222-4222-8222-222222222222", skills: ["Go"] },
    ];
    const { db, queries } = fakeDb([{ data: skills }, {}]);
    await queryGuidePage(db, { q: "script" });
    const or = queries[1]!.find((call) => call[0] === "or")![1] as string;
    assert.ok(or.endsWith("id.in.(11111111-1111-4111-8111-111111111111)"), or);
  });

  it("limits a seller page and a saved list", async () => {
    const { db, queries } = fakeDb();
    await queryGuidePage(db, {}, { sellerId: "s", ids: ["a", "b"] });
    assert.ok(has(queries[0]!, "eq", "seller_id", "s"));
    assert.ok(has(queries[0]!, "in", "id", ["a", "b"]));
    const none = fakeDb();
    assert.deepEqual(await queryGuidePage(none.db, {}, { ids: [] }), { rows: [], total: 0 });
    assert.equal(none.queries.length, 0);
  });

  it("is empty past the last page or before the fact columns exist, and fails otherwise", async () => {
    const past = fakeDb([{ error: { code: "PGRST103", message: "range" } }]);
    assert.deepEqual(await queryGuidePage(past.db, {}, { page: 9 }), { rows: [], total: 0 });
    const noColumn = fakeDb([{ error: { code: "42703", message: "column" } }]);
    assert.deepEqual(await queryGuidePage(noColumn.db, { city: "Pune" }), { rows: [], total: 0 });
    const broken = fakeDb([{ error: { code: "XX000", message: "boom" } }]);
    await assert.rejects(queryGuidePage(broken.db, {}), /boom/);
  });
});

describe("listing address", () => {
  it("reads known values only and writes them back", () => {
    const { filters, page } = parseBrowseParams({
      q: " react ",
      price: "cheap",
      experience: "1-2",
      difficulty: "hard",
      rounds: "x",
      page: "3",
      date_from: "yesterday",
    });
    assert.deepEqual(filters, { q: "react", experience: "1-2", difficulty: "hard" });
    assert.equal(page, 3);
    assert.equal(browseSearchParams(filters, page).toString(), "q=react&difficulty=hard&experience=1-2&page=3");
    assert.equal(parseBrowseParams({ page: "-4" }).page, 1);
  });
});
