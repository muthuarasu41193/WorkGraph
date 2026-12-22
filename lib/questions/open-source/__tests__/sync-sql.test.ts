/**
 * The whole bundled bank loaded through the real question bank migration (PGlite), so every row
 * passes the database's own checks, a second run writes nothing, and a takedown stays down.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { readRepoFile } from "../../../access/__tests__/helpers/db.ts";
import { plansDb } from "../../../plans/__tests__/helpers/db.ts";
import type { Bank } from "../build.ts";
import content from "../data/content.json" with { type: "json" };
import index from "../data/index.json" with { type: "json" };
import { syncOpenBank, type OpenBankDb } from "../sync.ts";

const bank = { index, content } as unknown as Bank;

/** The same statements sync-server.ts sends, run as service_role. */
function openDb(db: PGlite): OpenBankDb {
  async function asService<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    await db.exec("set role service_role");
    try {
      return (await db.query<T>(sql, params)).rows;
    } finally {
      await db.exec("reset role");
    }
  }
  const insert = (table: string, conflict: string, rows: object[]) => {
    const columns = Object.keys(rows[0]).join(", ");
    return asService(
      `insert into public.${table} (${columns})
       select ${columns} from json_populate_recordset(null::public.${table}, $1) on conflict (${conflict}) do nothing`,
      [JSON.stringify(rows)],
    ).then(() => undefined);
  };
  return {
    existing: () =>
      asService(`select id, status, created_at::text as "createdAt", updated_at::text as "updatedAt" from public.questions`),
    contentIds: async () =>
      (await asService<{ question_id: string }>("select question_id from public.question_content")).map((r) => r.question_id),
    rows: (ids) =>
      asService(
        `select id, status, created_at::text as "createdAt", updated_at::text as "updatedAt" from public.questions where id = any($1)`,
        [ids],
      ),
    ensureCompany: (slug, name) => insert("question_companies", "slug", [{ slug, name }]),
    insertQuestions: (rows) => insert("questions", "id", rows),
    insertContent: (rows) => insert("question_content", "question_id", rows),
    async publish(ids) {
      await asService(
        "update public.questions set status = 'published', updated_at = clock_timestamp() where id = any($1) and status = 'draft'",
        [ids],
      );
    },
  };
}

describe("loading the open-source bank", () => {
  let db: PGlite;
  before(async () => {
    db = await plansDb();
    await db.exec(await readRepoFile("supabase/migrations/20261229120000_question_bank.sql"));
  });
  after(async () => {
    await db.close();
  });

  const published = async () =>
    (await db.query<{ n: number }>("select count(*)::int as n from public.questions where status = 'published'")).rows[0].n;

  it("publishes every bundled question with its text, unreviewed", async () => {
    assert.ok(bank.index.length > 800);
    assert.equal((await syncOpenBank(bank, openDb(db))).written, bank.index.length);
    assert.equal(await published(), bank.index.length);
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from public.questions q join public.question_content c on c.question_id = q.id where q.reviewed_at is null and q.label = 'practice'",
    );
    assert.equal(rows[0].n, bank.index.length);
  });

  it("writes nothing the second time and keeps a takedown down", async () => {
    await db.query("update public.questions set status = 'draft' where id = $1", [bank.index[0].id]);
    assert.equal((await syncOpenBank(bank, openDb(db))).written, 0);
    assert.equal(await published(), bank.index.length - 1);
  });

  it("finishes a run that stopped before publishing", async () => {
    const { id } = bank.index[1];
    await db.query("delete from public.question_content where question_id = $1", [id]);
    await db.query("update public.questions set status = 'draft', updated_at = created_at where id = $1", [id]);
    assert.equal((await syncOpenBank(bank, openDb(db))).written, 1);
    assert.equal(await published(), bank.index.length - 1);
  });
});
