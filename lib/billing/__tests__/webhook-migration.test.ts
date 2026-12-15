import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PGlite } from "@electric-sql/pglite";

import { freshDb, readRepoFile, U1 } from "../../access/__tests__/helpers/db.ts";

const MIGRATION = "supabase/migrations/20261224120000_payment_webhook_events_and_refunds.sql";
const PAYMENTS = "supabase/migrations/20261025120000_payments.sql";

/** The live payments table: the real statements from the payments migration, without its profiles trigger. */
async function paymentsDb(): Promise<PGlite> {
  const db = await freshDb();
  await db.exec(`insert into auth.users (id, email) values ('${U1}', 'a@x.test')`);
  const sql = readRepoFile(PAYMENTS);
  await db.exec(sql.slice(sql.indexOf("create table if not exists public.payments")));
  return db;
}

async function migrated(): Promise<PGlite> {
  const db = await paymentsDb();
  await db.exec(readRepoFile(MIGRATION));
  return db;
}

async function insertPayment(db: PGlite, status: string, order: string): Promise<void> {
  await db.query(
    "insert into public.payments (user_id, plan_id, amount_paise, currency, provider_order_id, status) values ($1,'pass_30',37900,'INR',$2,$3)",
    [U1, order, status],
  );
}

const HASH = "a".repeat(64);

describe("payment webhook events migration", () => {
  it("runs twice without error and keeps existing payments", async () => {
    const db = await paymentsDb();
    await insertPayment(db, "paid", "order_old");
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION));
    const rows = await db.query<{ status: string; refunded_at: string | null }>("select status, refunded_at from public.payments");
    assert.deepEqual(rows.rows, [{ status: "paid", refunded_at: null }]);
  });

  it("allows the refunded status and refund columns, still refuses unknown statuses and negative refunds", async () => {
    const db = await migrated();
    await insertPayment(db, "refunded", "o1");
    await db.query("update public.payments set refund_amount_paise = 100, refunded_at = now()");
    await assert.rejects(() => insertPayment(db, "chargeback", "o2"));
    await assert.rejects(() => db.query("update public.payments set refund_amount_paise = -1"));
  });

  it("stores each provider event id once", async () => {
    const db = await migrated();
    const insert = "insert into public.payment_webhook_events (event_id, event_type, payload_hash) values ($1,'payment.captured',$2)";
    await db.query(insert, ["evt_1", HASH]);
    await assert.rejects(() => db.query(insert, ["evt_1", HASH]));
    await db.query(insert, ["evt_2", HASH]);
  });

  it("rejects malformed hashes and statuses", async () => {
    const db = await migrated();
    await assert.rejects(() => db.query("insert into public.payment_webhook_events (event_id, event_type, payload_hash) values ('e','t','nothex')"));
    await assert.rejects(() =>
      db.query("insert into public.payment_webhook_events (event_id, event_type, payload_hash, status) values ('e','t',$1,'weird')", [HASH]),
    );
  });

  it("gives anon and authenticated no access to the event log, and the server can read and write it", async () => {
    const db = await migrated();
    for (const role of ["anon", "authenticated"]) {
      const result = await db.query<{ ok: boolean }>("select has_table_privilege($1, 'public.payment_webhook_events', 'select') as ok", [role]);
      assert.equal(result.rows[0].ok, false, role);
    }
    const server = await db.query<{ s: boolean; i: boolean; u: boolean; d: boolean }>(
      `select has_table_privilege('service_role','public.payment_webhook_events','select') as s,
              has_table_privilege('service_role','public.payment_webhook_events','insert') as i,
              has_table_privilege('service_role','public.payment_webhook_events','update') as u,
              has_table_privilege('service_role','public.payment_webhook_events','delete') as d`,
    );
    assert.deepEqual(server.rows[0], { s: true, i: true, u: true, d: false });
    const rls = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where relname = 'payment_webhook_events'");
    assert.equal(rls.rows[0].relrowsecurity, true);
  });

  it("has a rollback block, never drops or rewrites existing data, and never stores a payload", () => {
    const sql = readRepoFile(MIGRATION);
    assert.match(sql, /^-- Rollback/);
    const code = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(code, /\bdrop\s+(table|column|function)\b/i);
    assert.doesNotMatch(code, /\bupdate\s+public\./i);
    assert.doesNotMatch(code, /\bdelete\s+from\b/i);
    assert.doesNotMatch(code, /\bpayload\s+(jsonb|json|text)/i);
  });

  it("sits in the run-now bundle after phase 4 and before the founder seed, which stays last", () => {
    const bundle = readRepoFile("supabase/founder-panel-run-now.sql");
    const sql = readRepoFile(MIGRATION).trim();
    const phase4 = readRepoFile("supabase/migrations/20261223120000_plans_and_features.sql").trim();
    assert.ok(bundle.includes(sql));
    assert.ok(bundle.indexOf(phase4) < bundle.indexOf(sql));
    assert.ok(bundle.indexOf(sql) < bundle.indexOf("FOUNDER SEEDING"));
    assert.ok(bundle.indexOf("FOUNDER SEEDING") < bundle.lastIndexOf("commit;"));
  });
});
