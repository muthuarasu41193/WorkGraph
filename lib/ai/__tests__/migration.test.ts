import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addUsers, aiDb, AI_MIGRATION, failureAs, readRepoFile, U1, U2 } from "./helpers/db.ts";

const MONTH_START = "2026-12-01T00:00:00Z";

describe("AI limits migration", () => {
  it("runs twice without error or duplicate seed rows", async () => {
    const db = await aiDb();
    await db.exec(readRepoFile(AI_MIGRATION));
    const pricing = await db.query<{ model: string; input: string; output: string }>(
      "select model, input_usd_per_mtok::text as input, output_usd_per_mtok::text as output from public.ai_pricing",
    );
    assert.deepEqual(pricing.rows, [{ model: "openai/gpt-oss-120b", input: "0.150000", output: "0.600000" }]);
    const settings = await db.query("select * from public.ai_settings");
    assert.equal(settings.rows.length, 1);
    const features = await db.query<{ key: string }>(
      "select key from public.features where key in ('resume_parse','resume_analysis') order by key",
    );
    assert.deepEqual(features.rows.map((r) => r.key), ["resume_analysis", "resume_parse"]);
  });

  it("has a rollback block and only additive statements", () => {
    const sql = readRepoFile(AI_MIGRATION);
    assert.match(sql, /^-- Rollback/);
    const code = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(code, /\bdrop\s+(table|column|function)\b/i);
    assert.doesNotMatch(code, /\balter\s+table\s+\S+\s+(drop\s+column|rename)/i);
    assert.doesNotMatch(code, /\bupdate\s+public\./i);
  });

  it("the run-now bundle contains the migration and keeps the founder seed last", () => {
    const bundle = readRepoFile("supabase/founder-panel-run-now.sql");
    const sql = readRepoFile(AI_MIGRATION).trim();
    assert.ok(bundle.includes(sql));
    assert.ok(bundle.indexOf(sql) < bundle.indexOf("FOUNDER SEEDING"));
    assert.ok(bundle.indexOf("FOUNDER SEEDING") < bundle.lastIndexOf("commit;"));
  });

  it("lets feature_usage hold the two new keys and still rejects unknown ones", async () => {
    const db = await aiDb();
    await addUsers(db);
    for (const key of ["resume_parse", "resume_analysis", "cover_letter"]) {
      assert.equal(
        await failureAs(db, "service_role", `insert into public.feature_usage (user_id, feature) values ('${U1}', '${key}')`),
        null,
        key,
      );
    }
    const bad = await failureAs(
      db,
      "service_role",
      `insert into public.feature_usage (user_id, feature) values ('${U1}', 'made_up')`,
    );
    assert.match(bad ?? "", /violates check constraint/i);
  });
});

describe("AI tables: who can touch them", () => {
  it("ordinary users and anonymous visitors cannot read, write or run anything", async () => {
    const db = await aiDb();
    await addUsers(db);
    const statements = [
      "select * from public.ai_usage",
      `insert into public.ai_usage (user_id, feature, model, status) values ('${U1}', 'x', 'm', 'ok')`,
      "select * from public.ai_pricing",
      "update public.ai_pricing set input_usd_per_mtok = 0",
      "select * from public.ai_settings",
      "update public.ai_settings set monthly_budget_usd = 1000000",
      `select public.reserve_feature_use('${U1}', 'ats_score', 5, '${MONTH_START}')`,
      `select public.ai_spend_since('${MONTH_START}')`,
    ];
    for (const role of ["authenticated", "anon"]) {
      for (const sql of statements) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("service_role can record usage and read prices and settings", async () => {
    const db = await aiDb();
    await addUsers(db);
    const sql = `
      insert into public.ai_usage (user_id, feature, model, input_tokens, output_tokens, estimated_cost_usd, status)
        values ('${U1}', 'ats_score', 'openai/gpt-oss-120b', 3000, 2000, 0.00165, 'ok');
      select * from public.ai_pricing;
      select * from public.ai_settings;`;
    assert.equal(await failureAs(db, "service_role", sql), null);
  });

  it("rejects negative tokens, bad status and a second settings row", async () => {
    const db = await aiDb();
    await addUsers(db);
    for (const sql of [
      `insert into public.ai_usage (user_id, feature, model, input_tokens, status) values ('${U1}', 'x', 'm', -1, 'ok')`,
      `insert into public.ai_usage (user_id, feature, model, status) values ('${U1}', 'x', 'm', 'maybe')`,
      "insert into public.ai_settings (id) values (false)",
    ]) {
      assert.match((await failureAs(db, "service_role", sql)) ?? "", /violates check constraint|duplicate key/i, sql);
    }
  });

  it("keeps cost rows when the account is removed, without the user id", async () => {
    const db = await aiDb();
    await addUsers(db);
    await db.exec(
      `insert into public.ai_usage (user_id, feature, model, status) values ('${U2}', 'ats_score', 'm', 'ok')`,
    );
    await db.exec(`delete from auth.users where id = '${U2}'`);
    const { rows } = await db.query<{ user_id: string | null }>("select user_id from public.ai_usage");
    assert.deepEqual(rows, [{ user_id: null }]);
  });
});

describe("reserve_feature_use", () => {
  async function reserve(db: Awaited<ReturnType<typeof aiDb>>, user: string, limit: number, since = MONTH_START) {
    const { rows } = await db.query<{ id: string | null }>(
      "select public.reserve_feature_use($1, 'ats_score', $2, $3) as id",
      [user, limit, since],
    );
    return rows[0].id;
  }

  it("lets exactly `limit` uses through, then returns null", async () => {
    const db = await aiDb();
    await addUsers(db);
    const results = [] as (string | null)[];
    for (let i = 0; i < 4; i += 1) results.push(await reserve(db, U1, 3, "2000-01-01T00:00:00Z"));
    assert.deepEqual(results.map((r) => r !== null), [true, true, true, false]);
    const { rows } = await db.query<{ n: number }>("select count(*)::int as n from public.feature_usage");
    assert.equal(rows[0].n, 3);
  });

  it("never lets a burst of simultaneous requests pass the limit", async () => {
    const db = await aiDb();
    await addUsers(db);
    const results = await Promise.all(Array.from({ length: 12 }, () => reserve(db, U1, 5, "2000-01-01T00:00:00Z")));
    assert.equal(results.filter((r) => r !== null).length, 5);
    const { rows } = await db.query<{ n: number }>("select count(*)::int as n from public.feature_usage");
    assert.equal(rows[0].n, 5);
  });

  it("counts per user and per feature, and ignores uses before the window", async () => {
    const db = await aiDb();
    await addUsers(db);
    await db.exec(`insert into public.feature_usage (user_id, feature, created_at)
      values ('${U1}', 'ats_score', '2026-11-30T23:00:00Z'), ('${U1}', 'ats_score', '2026-11-29T23:00:00Z'),
             ('${U1}', 'tailoring', '2026-12-05T00:00:00Z')`);
    assert.notEqual(await reserve(db, U1, 1), null, "old rows and other features do not count");
    assert.equal(await reserve(db, U1, 1), null);
    assert.notEqual(await reserve(db, U2, 1), null, "another user is separate");
  });

  it("returns null for a zero or negative limit", async () => {
    const db = await aiDb();
    await addUsers(db);
    assert.equal(await reserve(db, U1, 0), null);
    assert.equal(await reserve(db, U1, -1), null);
  });
});

describe("ai_spend_since", () => {
  it("adds up cost from the start of the window", async () => {
    const db = await aiDb();
    await addUsers(db);
    await db.exec(`insert into public.ai_usage (user_id, feature, model, estimated_cost_usd, status, created_at) values
      ('${U1}', 'a', 'm', 0.5, 'ok', '2026-12-02T00:00:00Z'),
      ('${U2}', 'b', 'm', 0.25, 'ok', '2026-12-03T00:00:00Z'),
      ('${U1}', 'a', 'm', 9, 'ok', '2026-11-02T00:00:00Z')`);
    const { rows } = await db.query<{ total: string }>(`select public.ai_spend_since('${MONTH_START}')::text as total`);
    assert.equal(Number(rows[0].total), 0.75);
  });
});
