/** The My preparation table in a real Postgres (PGlite): own rows only, and no writes from a browser. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { addUsers, failureAs, freshDb, readRepoFile, U1, U2 } from "../../access/__tests__/helpers/db.ts";

const MIGRATION = "supabase/migrations/20270101120000_vault_prep_items.sql";
const RUN_NOW = "supabase/vault-prep-run-now.sql";
const GUIDE = "44444444-4444-4444-8444-444444444444";
const lf = (text: string) => text.replace(/\r\n/g, "\n").trim();

let db: PGlite;

async function visibleTo(userId: string): Promise<number> {
  await db.exec(`select set_config('app.uid', '${userId}', false); set role authenticated;`);
  try {
    return (await db.query("select 1 from public.vault_prep_items")).rows.length;
  } finally {
    await db.exec("reset role");
  }
}

const insert = (user: string, kind: string, experience: string, question: string) =>
  `insert into public.vault_prep_items (user_id, kind, experience_id, question_id)
   values ('${user}', '${kind}', ${experience}, '${question}')`;

before(async () => {
  db = await freshDb();
  await db.exec(`
    create or replace function auth.uid() returns uuid language sql
      as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    create table public.vault_experiences (id uuid primary key);
    insert into public.vault_experiences values ('${GUIDE}');
  `);
  await addUsers(db);
  await db.exec(readRepoFile(MIGRATION));
  await db.exec(readRepoFile(MIGRATION));
  assert.equal(await failureAs(db, "service_role", insert(U1, "guide", `'${GUIDE}'`, "q-abc1")), null);
  assert.equal(await failureAs(db, "service_role", insert(U1, "bank", "null", "bank-1")), null);
});

after(async () => {
  await db.close();
});

describe("vault_prep_items", () => {
  it("shows a person their own rows only", async () => {
    assert.equal(await visibleTo(U1), 2);
    assert.equal(await visibleTo(U2), 0);
  });

  it("hides everything from visitors", async () => {
    assert.match((await failureAs(db, "anon", "select * from public.vault_prep_items")) ?? "", /permission denied/);
  });

  it("takes no writes from a signed-in browser", async () => {
    for (const sql of [
      insert(U2, "guide", `'${GUIDE}'`, "q-abc1"),
      "update public.vault_prep_items set note = 'x'",
      "delete from public.vault_prep_items",
    ]) {
      assert.match((await failureAs(db, "authenticated", sql)) ?? "", /permission denied/, sql);
    }
  });

  it("holds one row per person and question, bank questions included", async () => {
    assert.match((await failureAs(db, "service_role", insert(U1, "bank", "null", "bank-1"))) ?? "", /duplicate key/);
  });

  it("ties a guide question to its guide", async () => {
    assert.match((await failureAs(db, "service_role", insert(U2, "guide", "null", "q-abc1"))) ?? "", /violates check/);
    assert.match((await failureAs(db, "service_role", insert(U2, "bank", `'${GUIDE}'`, "b"))) ?? "", /violates check/);
  });

  it("gives the same SQL to run by hand", () => {
    assert.equal(lf(readRepoFile(RUN_NOW)), lf(readRepoFile(MIGRATION)));
  });
});
