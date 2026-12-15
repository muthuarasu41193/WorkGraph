import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { adminDb, failureAs, readRepoFile } from "../../admin/__tests__/helpers/db.ts";

const MIGRATION = "supabase/migrations/20261225120000_business_cost_assumptions.sql";

async function analyticsDb() {
  const db = await adminDb();
  await db.exec(readRepoFile(MIGRATION));
  return db;
}

describe("cost assumptions migration", () => {
  it("runs a second time, keeps one row with the defaults", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION));
    const rows = await db.query<{ payment_fee_percent: string; payment_fixed_fee_inr: string; usd_inr_rate: string }>("select * from public.business_cost_assumptions");
    assert.equal(rows.rows.length, 1);
    assert.equal(Number(rows.rows[0].payment_fee_percent), 2.36);
    assert.equal(Number(rows.rows[0].payment_fixed_fee_inr), 0);
    assert.equal(Number(rows.rows[0].usd_inr_rate), 95);
  });

  it("works whether or not payments exists, and indexes it when it does", async () => {
    const without = await adminDb();
    await without.exec(readRepoFile(MIGRATION));
    const db = await adminDb();
    await db.exec("create table public.payments (id uuid primary key, status text, created_at timestamptz default now())");
    await db.exec(readRepoFile(MIGRATION));
    const idx = await db.query<{ indexname: string }>("select indexname from pg_indexes where tablename in ('payments','feature_usage')");
    const names = idx.rows.map((r) => r.indexname);
    assert.ok(names.includes("payments_status_created_idx"));
    assert.ok(names.includes("feature_usage_created_idx"));
  });

  it("has a rollback block and only additive statements", () => {
    const sql = readRepoFile(MIGRATION);
    assert.match(sql, /^-- Rollback/);
    const code = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(code, /\bdrop\s+(table|column|function|index)\b/i);
    assert.doesNotMatch(code, /\balter\s+table\s+\S+\s+(drop|rename)/i);
    assert.doesNotMatch(code, /\bupdate\s+public\./i);
    assert.doesNotMatch(code, /profiles|jobs/i);
  });

  it("is in the run-now bundle after phase 5 and before the founder seed, which stays last", () => {
    const bundle = readRepoFile("supabase/founder-panel-run-now.sql");
    const sql = readRepoFile(MIGRATION).trim();
    assert.ok(bundle.includes(sql));
    const phase5 = readRepoFile("supabase/migrations/20261224120000_payment_webhook_events_and_refunds.sql").trim();
    assert.ok(bundle.indexOf(phase5) < bundle.indexOf(sql));
    assert.ok(bundle.indexOf(sql) < bundle.indexOf("FOUNDER SEEDING"));
    assert.ok(bundle.indexOf("FOUNDER SEEDING") < bundle.lastIndexOf("commit;"));
  });

  it("anon and authenticated cannot read or write; the service role can read and update", async () => {
    const db = await analyticsDb();
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [
        "select * from public.business_cost_assumptions",
        "update public.business_cost_assumptions set usd_inr_rate = 1",
        `insert into public.business_cost_assumptions (id, usd_inr_rate) values (false, 90)`,
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
    assert.equal(await failureAs(db, "service_role", "select * from public.business_cost_assumptions"), null);
    assert.equal(await failureAs(db, "service_role", "update public.business_cost_assumptions set usd_inr_rate = 90"), null);
    assert.match((await failureAs(db, "service_role", "delete from public.business_cost_assumptions")) ?? "", /permission denied/i);
  });

  it("refuses out-of-range values and a second row", async () => {
    const db = await analyticsDb();
    for (const set of ["payment_fee_percent = 21", "payment_fee_percent = -1", "payment_fixed_fee_inr = 1001", "usd_inr_rate = 0", "usd_inr_rate = 1001"]) {
      assert.match((await failureAs(db, "service_role", `update public.business_cost_assumptions set ${set}`)) ?? "", /violates check constraint/i, set);
    }
    assert.match((await failureAs(db, "service_role", "insert into public.business_cost_assumptions (id) values (false)")) ?? "", /violates check constraint/i);
    assert.match((await failureAs(db, "service_role", "insert into public.business_cost_assumptions (id) values (true)")) ?? "", /duplicate key/i);
  });
});
