import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { loadSellerGuides, loadViewDays, recordGuideView } from "../seller-dashboard-store";

type Row = Record<string, unknown>;

function fakeDb(tables: Record<string, Row[]>, error: { code: string } | null = null) {
  const rpcCalls: Row[] = [];
  const from = (table: string) => {
    let rows = tables[table] ?? [];
    const query = {
      select: () => query,
      order: () => query,
      eq: (column: string, value: unknown) => ((rows = rows.filter((row) => row[column] === value)), query),
      in: (column: string, values: unknown[]) => ((rows = rows.filter((row) => values.includes(row[column]))), query),
      gte: (column: string, value: string) => ((rows = rows.filter((row) => String(row[column]) >= value)), query),
      range: (start: number, end: number) => ((rows = rows.slice(start, end + 1)), query),
      limit: (count: number) => ((rows = rows.slice(0, count)), query),
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: error ? null : rows, error }).then(resolve),
    };
    return query;
  };
  const rpc = async (name: string, args: Row) => (rpcCalls.push({ name, ...args }), { data: null, error });
  return { db: { from, rpc } as unknown as SupabaseClient, rpcCalls };
}

const guide = (id: string, seller: string, status: string, publishedAt: string | null) => ({
  id,
  seller_id: seller,
  company: "Acme",
  role: "Analyst",
  status,
  published_at: publishedAt,
  removed_at: null,
});

describe("seller dashboard reads", () => {
  it("returns only this seller's guides that have been on sale", async () => {
    const { db } = fakeDb({
      vault_experiences: [
        guide("live", "s1", "published", "2026-12-01"),
        guide("hidden", "s1", "archived", "2026-12-01"),
        guide("draft", "s1", "draft", null),
        guide("deleted", "s1", "archived", null),
        guide("theirs", "s2", "published", "2026-12-01"),
      ],
    });
    const guides = await loadSellerGuides(db, "s1");
    assert.deepEqual(
      guides.map((item) => [item.id, item.live, item.title]),
      [
        ["live", true, "Acme, Analyst"],
        ["hidden", false, "Acme, Analyst"],
      ],
    );
  });

  it("reads view days for the given guides only", async () => {
    const { db } = fakeDb({
      vault_guide_views_daily: [
        { experience_id: "e1", day: "2026-12-30", views: 3 },
        { experience_id: "e9", day: "2026-12-30", views: 8 },
      ],
    });
    const views = await loadViewDays(db, ["e1"], "2026-01-01");
    assert.deepEqual(views?.days, [{ experienceId: "e1", day: "2026-12-30", views: 3 }]);
    assert.equal(views?.countedSince, "2026-12-30");
  });

  it("treats a missing views table as not counted yet", async () => {
    const { db } = fakeDb({}, { code: "PGRST205" });
    assert.equal(await loadViewDays(db, ["e1"], "2026-01-01"), null);
  });

  it("fails loudly on any other read error", async () => {
    const { db } = fakeDb({}, { code: "57014" });
    await assert.rejects(loadViewDays(db, ["e1"], "2026-01-01"));
    await assert.rejects(loadSellerGuides(db, "s1"));
  });

  it("records a view and stays quiet until the SQL has been run", async () => {
    const { db, rpcCalls } = fakeDb({});
    await recordGuideView(db, "e1");
    assert.deepEqual(rpcCalls, [{ name: "record_vault_guide_view", p_experience_id: "e1" }]);
    await recordGuideView(fakeDb({}, { code: "PGRST202" }).db, "e1");
  });
});
