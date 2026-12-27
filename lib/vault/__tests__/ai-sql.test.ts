/** The Vault AI tables and the shared monthly allowance in a real Postgres (PGlite). */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { addUsers, failureAs, freshDb, readRepoFile, U1, U2 } from "../../access/__tests__/helpers/db.ts";

const MIGRATION = "supabase/migrations/20270102120000_vault_ai.sql";
const RUN_NOW = "supabase/vault-ai-run-now.sql";
const GUIDE = "44444444-4444-4444-8444-444444444444";
const BANK = "55555555-5555-4555-8555-555555555555";
const lf = (text: string) => text.replace(/\r\n/g, "\n").trim();

let db: PGlite;

async function visibleTo(userId: string, table: string): Promise<number> {
  await db.exec(`select set_config('app.uid', '${userId}', false); set role authenticated;`);
  try {
    return (await db.query(`select 1 from public.${table}`)).rows.length;
  } finally {
    await db.exec("reset role");
  }
}

const reserve = async (user: string, kind: string, limit: number) =>
  (await db.query<{ id: string | null }>(`select public.reserve_vault_ai_use('${user}', '${kind}', ${limit}) as id`)).rows[0].id;
const reserveBank = async (user: string, limit: number) =>
  (await db.query<{ id: string | null }>(`select public.reserve_practice_attempt('${user}', '${BANK}', 'free', ${limit}) as id`))
    .rows[0].id;

before(async () => {
  db = await freshDb();
  await db.exec(`
    create or replace function auth.uid() returns uuid language sql
      as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    create table public.vault_experiences (id uuid primary key);
    insert into public.vault_experiences values ('${GUIDE}');
    create table public.questions (id uuid primary key, company_slug text);
    insert into public.questions values ('${BANK}', 'acme');
    create table public.practice_attempts (
      id uuid primary key default gen_random_uuid(), user_id uuid not null, question_id uuid not null,
      source text not null, created_at timestamptz not null default now());
  `);
  await addUsers(db);
  await db.exec(readRepoFile(MIGRATION));
  await db.exec(readRepoFile(MIGRATION));
});

after(async () => {
  await db.close();
});

describe("vault AI SQL", () => {
  it("counts feedback, coach, mock and bank feedback against one monthly number", async () => {
    assert.ok(await reserve(U1, "coach", 3));
    assert.ok(await reserveBank(U1, 3));
    assert.ok(await reserve(U1, "mock", 3));
    assert.equal(await reserve(U1, "feedback", 3), null);
    assert.equal(await reserveBank(U1, 3), null);
    assert.ok(await reserve(U1, "feedback", -1), "the founder is not capped");
    assert.ok(await reserve(U2, "feedback", 1), "each person has their own count");
  });

  it("still counts Vault AI uses after the question bank SQL is run again", async () => {
    for (const file of ["supabase/migrations/20261231140000_practice_and_pay.sql", "supabase/question-bank-run-now.sql"]) {
      const older = lf(readRepoFile(file)).match(/create or replace function public\.reserve_practice_attempt[\s\S]*?\n\$\$;/)?.[0];
      assert.ok(older, file);
      await db.exec(older);
      assert.equal(await reserveBank(U1, 3), null, file);
    }
    await db.exec(readRepoFile(MIGRATION));
  });

  it("forgets last month's uses", async () => {
    await db.exec(`update public.vault_ai_uses set created_at = now() - interval '40 days' where user_id = '${U2}'`);
    assert.ok(await reserve(U2, "feedback", 1));
  });

  it("locks per person before counting, with the same key as bank feedback", () => {
    const sql = readRepoFile(MIGRATION);
    assert.equal(sql.match(/pg_advisory_xact_lock\(hashtextextended\('practice:' \|\| p_user::text, 0\)\)/g)?.length, 2);
  });

  it("lets only the server call the reserve functions", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      const sql = `select public.reserve_vault_ai_use('${U1}', 'coach', -1)`;
      assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/);
    }
  });

  it("shows a person their own rows only, with no writes from a browser", async () => {
    await db.exec(`
      insert into public.vault_mock_sessions (id, user_id, settings, questions)
        values ('66666666-6666-4666-8666-666666666666', '${U1}', '{}', '[]');
      insert into public.vault_ai_results (user_id, kind, experience_id, question_id, state)
        values ('${U1}', 'guide', '${GUIDE}', 'q-abc1', 'done');
    `);
    for (const table of ["vault_ai_uses", "vault_mock_sessions", "vault_ai_results"]) {
      assert.ok((await visibleTo(U1, table)) > 0, table);
      if (table !== "vault_ai_uses") assert.equal(await visibleTo(U2, table), 0, table);
      assert.match((await failureAs(db, "anon", `select * from public.${table}`)) ?? "", /permission denied/);
      assert.match((await failureAs(db, "authenticated", `delete from public.${table}`)) ?? "", /permission denied/);
    }
  });

  it("holds one answer per mock question", async () => {
    const row = `insert into public.vault_ai_results (user_id, kind, question_id, session_id, position, state)
      values ('${U1}', 'bank', '${BANK}', '66666666-6666-4666-8666-666666666666', 0, 'pending')`;
    assert.equal(await failureAs(db, "service_role", row), null);
    assert.match((await failureAs(db, "service_role", row)) ?? "", /duplicate key/);
  });

  it("has no column that could hold an answer", () => {
    assert.doesNotMatch(readRepoFile(MIGRATION), /^\s*(answer|answer_text|reply|prompt)\s+\w/m);
  });

  it("gives the same SQL to run by hand", () => {
    assert.equal(lf(readRepoFile(RUN_NOW)), lf(readRepoFile(MIGRATION)));
  });
});
