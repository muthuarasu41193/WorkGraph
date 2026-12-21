import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PASS_PLANS } from "../../billing/plans.ts";
import { fallbackLimits, fallbackPlans } from "../fallback.ts";
import { failureAs, PLANS_MIGRATION, plansDb, readRepoFile } from "./helpers/db.ts";

describe("plans migration", () => {
  it("runs a second time without error and without duplicating seeds", async () => {
    const db = await plansDb();
    await db.exec(readRepoFile(PLANS_MIGRATION));
    const plans = await db.query<{ n: number }>("select count(*)::int as n from public.plans");
    const limits = await db.query<{ n: number }>("select count(*)::int as n from public.plan_features");
    assert.equal(plans.rows[0].n, 4);
    assert.equal(limits.rows[0].n, 28);
  });

  it("has a rollback block and only additive statements", () => {
    const sql = readRepoFile(PLANS_MIGRATION);
    assert.match(sql, /^-- Rollback/);
    const code = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(code, /\bdrop\s+(table|column|function)\b/i);
    assert.doesNotMatch(code, /\balter\s+table\s+\S+\s+(drop|rename)/i);
    assert.doesNotMatch(code, /\bupdate\s+public\./i);
    assert.doesNotMatch(code, /profiles/i);
  });

  it("is in the run-now bundle after phase 3 and before the founder seed, which stays last", () => {
    const bundle = readRepoFile("supabase/founder-panel-run-now.sql");
    const sql = readRepoFile(PLANS_MIGRATION).trim();
    assert.ok(bundle.includes(sql));
    const phase3 = readRepoFile("supabase/migrations/20261222120000_admin_panel_v1.sql").trim();
    assert.ok(bundle.indexOf(phase3) < bundle.indexOf(sql));
    assert.ok(bundle.indexOf(sql) < bundle.indexOf("FOUNDER SEEDING"));
    assert.ok(bundle.indexOf("FOUNDER SEEDING") < bundle.lastIndexOf("commit;"));
  });

  it("the seed equals the built-in plans, prices and limits the code falls back to", async () => {
    const db = await plansDb();
    // Later migrations that add a limited feature seed its rows too.
    await db.exec(readRepoFile("supabase/migrations/20261229120000_question_bank.sql"));
    await db.exec(readRepoFile("supabase/migrations/20261231140000_practice_and_pay.sql"));
    const plans = await db.query<Record<string, unknown>>("select * from public.plans order by key");
    const byKey = new Map(plans.rows.map((row) => [String(row.key), row]));
    for (const plan of fallbackPlans()) {
      const row = byKey.get(plan.key);
      assert.ok(row, plan.key);
      assert.equal(row.price_inr, plan.priceInr);
      assert.equal(row.duration_days, plan.durationDays);
      assert.equal(row.tier, plan.tier);
      assert.equal(row.active, plan.active);
      assert.equal(row.name, plan.name);
    }
    assert.equal(byKey.get("pass_30")?.price_inr, PASS_PLANS.pass_30.basePaise / 100);
    // The seed holds the rupee amounts from before checkout moved to dollars. The code also keeps the rate-era ones.
    const seededPrevious = (byKey.get("pass_90")?.previous_amounts_paise ?? []) as number[];
    for (const amount of seededPrevious) assert.ok(PASS_PLANS.pass_90.legacyAmountsPaise.includes(amount), String(amount));

    const limits = await db.query<{ plan_key: string; feature_key: string; limit_value: number }>("select * from public.plan_features");
    const seeded = new Map(limits.rows.map((row) => [`${row.plan_key}:${row.feature_key}`, row.limit_value]));
    for (const row of fallbackLimits()) {
      assert.equal(seeded.get(`${row.planKey}:${row.featureKey}`), row.limit, `${row.planKey}:${row.featureKey}`);
    }
    assert.equal(seeded.size, fallbackLimits().length);
  });

  it("ordinary users and anonymous visitors cannot read or write plans", async () => {
    const db = await plansDb();
    for (const role of ["authenticated", "anon"]) {
      for (const sql of [
        "select * from public.plans",
        "select * from public.plan_features",
        "update public.plans set price_inr = 1",
        "insert into public.plans (key, name, tier) values ('hack', 'x', 'free')",
        "update public.plan_features set limit_value = -1",
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("service_role can read, add and edit plans and limits but not delete them", async () => {
    const db = await plansDb();
    assert.equal(await failureAs(db, "service_role", "select * from public.plans"), null);
    assert.equal(await failureAs(db, "service_role", "update public.plans set name = 'Free tier' where key = 'free'"), null);
    assert.equal(await failureAs(db, "service_role", "update public.plan_features set limit_value = 4 where plan_key = 'free' and feature_key = 'cover_letter'"), null);
    assert.match((await failureAs(db, "service_role", "delete from public.plans where key = 'free'")) ?? "", /permission denied/i);
  });

  it("refuses bad keys, negative or huge prices, bad limits and a purchasable plan with no price", async () => {
    const db = await plansDb();
    const insert = (values: string) => `insert into public.plans (key, name, tier, price_inr, duration_days, active) values ${values}`;
    for (const sql of [
      insert("('Bad Key', 'x', 'premium', 500, 30, false)"),
      insert("('neg', 'x', 'premium', -1, 30, false)"),
      insert("('huge', 'x', 'premium', 100001, 30, false)"),
      insert("('free_buy', 'x', 'premium', 0, 30, true)"),
      insert("('no_days', 'x', 'premium', 500, null, true)"),
      insert("('weird', 'x', 'gold', 500, 30, false)"),
      "update public.plan_features set limit_value = -2 where plan_key = 'free'",
      "update public.plan_features set limit_value = 1000001 where plan_key = 'free'",
      "update public.plans set active = true, price_inr = 0, price_usd_cents = 0 where key = 'pass_30'",
    ]) {
      assert.match((await failureAs(db, "service_role", sql)) ?? "", /violates check constraint/i, sql);
    }
    assert.equal(await failureAs(db, "service_role", insert("('pass_14', 'Pass 14', 'premium', 299, 14, true)")), null);
  });

  it("refuses a limit for a feature that is not in the catalog", async () => {
    const db = await plansDb();
    const sql = "insert into public.plan_features (plan_key, feature_key, limit_value) values ('free', 'nope', 1)";
    assert.match((await failureAs(db, "service_role", sql)) ?? "", /foreign key/i);
  });
});
