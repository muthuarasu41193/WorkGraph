/**
 * The question bank migration in a real Postgres (PGlite), with the app's unlock code on top:
 * a locked text cannot be read by a visitor or a free user, and the 6th unlock in a month is refused.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { addUsers, failureAs, readRepoFile, U1, U2 } from "../../access/__tests__/helpers/db.ts";
import { fakeDb } from "../../access/__tests__/helpers/fake-db.ts";
import { plansDb } from "../../plans/__tests__/helpers/db.ts";
import { canUse, type Entitlement } from "../../subscription/entitlements.ts";
import { unlockQuestion, viewQuestion, type QuestionAccessDb, type UnlockStatus } from "../access.ts";

const MIGRATION = "supabase/migrations/20261229120000_question_bank.sql";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lf = (text: string) => text.replace(/\r\n/g, "\n").trim();

async function seed(db: PGlite): Promise<void> {
  await db.exec("insert into public.question_companies (slug, name) values ('acme', 'Acme')");
  for (let n = 1; n <= 8; n += 1) {
    const status = n === 8 ? "draft" : "published";
    await db.exec(`
      insert into public.questions (id, company_slug, title, role, round, topic, difficulty, status)
        values ('${id(n)}', 'acme', 'Question number ${n}', 'Engineer', 'coding', 'Arrays', 'easy', '${status}');
      insert into public.question_content (question_id, body, checklist)
        values ('${id(n)}', 'SECRET-${n}', array['CHECK-${n}']);
    `);
  }
}

/** The same calls lib/questions/server.ts makes, run as service_role. */
function accessDb(db: PGlite): QuestionAccessDb {
  async function asService<T>(sql: string, params: unknown[]): Promise<T[]> {
    await db.exec("set role service_role");
    try {
      return (await db.query<T>(sql, params)).rows;
    } finally {
      await db.exec("reset role");
    }
  }
  return {
    async hasUnlock(userId, questionId) {
      const rows = await asService(
        "select 1 from public.question_unlocks where user_id = $1 and question_id = $2",
        [userId, questionId],
      );
      return rows.length > 0;
    },
    async unlock(userId, questionId, limit) {
      const [row] = await asService<{ result: { status: UnlockStatus; used: number } }>(
        "select public.unlock_question($1, $2, $3) as result",
        [userId, questionId, limit],
      );
      return row.result;
    },
    async readContent(questionId) {
      const [row] = await asService<{ body: string; checklist: string[] }>(
        `select c.body, c.checklist from public.question_content c
           join public.questions q on q.id = c.question_id and q.status = 'published'
          where c.question_id = $1`,
        [questionId],
      );
      return row ?? null;
    },
  };
}

async function usedThisMonth(db: PGlite, userId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    "select count(*)::int as n from public.question_unlocks where user_id = $1",
    [userId],
  );
  return rows[0].n;
}

/** The real entitlement code, for a signed-in person with no Pass, grant or staff role. */
function freeEntitlement(db: PGlite) {
  return (userId: string): Promise<Entitlement> =>
    canUse(userId, "question_unlock", {
      db: fakeDb(),
      readSubscription: async () => ({ tier: "free", isActive: false }),
      countUsage: () => usedThisMonth(db, userId),
    });
}

describe("question bank in Postgres", () => {
  let db: PGlite;

  before(async () => {
    db = await plansDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION)); // safe to run again
    await addUsers(db);
    await seed(db);
  });

  after(() => db.close());

  it("adds an editable free limit of 5 to the plan tables", async () => {
    const { rows } = await db.query<{ plan_key: string; limit_value: number }>(
      "select plan_key, limit_value from public.plan_features where feature_key = 'question_unlock' order by plan_key",
    );
    assert.deepEqual(rows.map((row) => [row.plan_key, row.limit_value]), [
      ["free", 5], ["pass_30", -1], ["pass_90", -1], ["pro", -1],
    ]);
  });

  it("never lets a visitor or signed-in user read or write a question's text", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [
        "select * from public.question_content",
        "select body from public.question_content",
        "select q.title, c.body from public.questions q join public.question_content c on c.question_id = q.id",
        "select reviewed_by from public.questions",
        "update public.question_content set body = 'x'",
        "update public.questions set status = 'published'",
        `insert into public.question_unlocks (user_id, question_id) values ('${U1}', '${id(1)}')`,
        "delete from public.question_unlocks",
        `select public.unlock_question('${U1}', '${id(1)}', 100)`,
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("shows published titles only to visitors", async () => {
    await db.exec("set role anon");
    const { rows } = await db.query("select id, title from public.questions");
    await db.exec("reset role");
    assert.equal(rows.length, 7);
  });

  it("opens 5 questions, refuses the 6th, and keeps the opened ones open", async () => {
    const deps = { db: accessDb(db), entitlement: freeEntitlement(db) };

    assert.equal((await viewQuestion(U1, id(1), deps)).state, "locked");
    for (let n = 1; n <= 5; n += 1) {
      const view = await unlockQuestion(U1, id(n), deps);
      assert.equal(view.state, "open", `unlock ${n}`);
    }
    const sixth = await unlockQuestion(U1, id(6), deps);
    assert.equal(sixth.state, "limit");
    assert.doesNotMatch(JSON.stringify(sixth), /SECRET|CHECK/);
    const look = await viewQuestion(U1, id(6), deps);
    assert.equal(look.state, "limit");
    assert.doesNotMatch(JSON.stringify(look), /SECRET|CHECK/);

    assert.equal((await viewQuestion(U1, id(2), deps)).state, "open");
    assert.equal((await unlockQuestion(U1, id(2), deps)).state, "open");
    assert.equal(await usedThisMonth(db, U1), 5);
  });

  it("refuses the 6th in the database even if the server's count is stale", async () => {
    const result = await accessDb(db).unlock(U1, id(7), 5);
    assert.deepEqual(result, { status: "limit", used: 5 });
  });

  it("does not count last month's unlocks", async () => {
    await db.exec(`update public.question_unlocks set created_at = now() - interval '40 days' where user_id = '${U1}'`);
    assert.equal((await accessDb(db).unlock(U1, id(7), 5)).status, "unlocked");
  });

  it("records nothing for an unlimited plan and never opens a draft", async () => {
    const access = accessDb(db);
    assert.equal((await access.unlock(U2, id(1), -1)).status, "unlimited");
    assert.equal(await usedThisMonth(db, U2), 0);
    assert.equal((await access.unlock(U2, id(8), -1)).status, "not_found");
    assert.equal(await access.readContent(id(8)), null);
  });

  it("gives a suspended account nothing", async () => {
    const view = await viewQuestion(U1, id(1), {
      db: accessDb(db),
      entitlement: async () => ({ allowed: false, used: 0, limit: 5, resetsAt: null, tier: "free", reason: "suspended" }),
    });
    assert.deepEqual(view, { state: "refused", reason: "suspended" });
  });

  it("shows up as applied in verify-live-schema.sql", async () => {
    const { rows } = await db.query<{ check_name: string; status: string }>(readRepoFile("supabase/verify-live-schema.sql"));
    const questions = rows.filter((row) => row.check_name.startsWith("question bank"));
    assert.equal(questions.length, 5);
    assert.deepEqual(questions.filter((row) => row.status !== "ok"), []);
  });

  it("is in the run-now bundle", () => {
    assert.ok(lf(readRepoFile("supabase/question-bank-run-now.sql")).includes(lf(readRepoFile(MIGRATION))));
  });
});
