/** The Phase 5 SQL in a real Postgres: access rules and the device function. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { addUsers, failureAs, readRepoFile, U1, U2 } from "../../access/__tests__/helpers/db.ts";
import { plansDb } from "../../plans/__tests__/helpers/db.ts";

const MIGRATION = "supabase/migrations/20261231150000_growth.sql";

describe("phase 5 SQL", () => {
  let db: PGlite;

  before(async () => {
    db = await plansDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION)); // safe to run again
    await addUsers(db);
  });

  after(() => db.close());

  async function asService(sql: string, params: unknown[] = []): Promise<unknown> {
    await db.exec("set role service_role");
    try {
      return (await db.query<{ r: unknown }>(sql, params)).rows[0].r;
    } finally {
      await db.exec("reset role");
    }
  }
  const register = (user: string, hash: string, limit = 2) =>
    asService("select public.register_device($1, $2, $3) as r", [user, hash, limit]);
  const hash = (name: string) => name.padEnd(64, "0");

  it("is the same SQL as the file the owner runs", () => {
    const lf = (text: string) => text.replace(/\r\n/g, "\n").trim();
    assert.ok(lf(readRepoFile("supabase/question-bank-run-now.sql")).includes(lf(readRepoFile(MIGRATION))));
  });

  it("gives visitors and signed-in users no access to any of it", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [
        "select * from public.reminder_prefs",
        "select * from public.reminder_sends",
        "select * from public.ambassadors",
        "select * from public.ambassador_referrals",
        "select * from public.user_devices",
        `insert into public.ambassadors (user_id, code, college, status) values ('${U1}', 'ABCD2345', 'X college', 'approved')`,
        `select public.register_device('${U1}', 'x', 3)`,
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("makes each unsubscribe token long, random and unique", async () => {
    await asService("insert into public.reminder_prefs (user_id, enabled) values ($1, true) returning 1 as r", [U1]);
    await asService("insert into public.reminder_prefs (user_id) values ($1) returning 1 as r", [U2]);
    const tokens = (await db.query<{ unsubscribe_token: string }>("select unsubscribe_token from public.reminder_prefs")).rows;
    assert.equal(tokens.length, 2);
    for (const row of tokens) assert.match(row.unsubscribe_token, /^[a-f0-9]{64}$/);
    assert.notEqual(tokens[0].unsubscribe_token, tokens[1].unsubscribe_token);
    const off = await db.query<{ enabled: boolean }>("select enabled from public.reminder_prefs where user_id = $1", [U2]);
    assert.equal(off.rows[0].enabled, false);
  });

  it("sends one reminder once", async () => {
    const app = "00000000-0000-4000-8000-0000000000aa";
    await asService("insert into public.reminder_sends (user_id, application_id, days_before) values ($1, $2, 3) returning 1 as r", [U1, app]);
    await assert.rejects(
      asService("insert into public.reminder_sends (user_id, application_id, days_before) values ($1, $2, 3) returning 1 as r", [U1, app]),
    );
  });

  it("allows only well-formed codes and counts a sign-up once", async () => {
    await assert.rejects(asService("insert into public.ambassadors (user_id, code, college) values ($1, 'bad', 'College') returning 1 as r", [U1]));
    await asService("insert into public.ambassadors (user_id, code, college, status) values ($1, 'ABCD2345', 'College', 'approved') returning 1 as r", [U1]);
    await asService("insert into public.ambassador_referrals (referred_user_id, code) values ($1, 'ABCD2345') returning 1 as r", [U2]);
    await assert.rejects(asService("insert into public.ambassador_referrals (referred_user_id, code) values ($1, 'ABCD2345') returning 1 as r", [U2]));
  });

  it("lets two browsers in, refuses a third, and remembers the first two", async () => {
    assert.equal(await register(U1, hash("a")), "ok");
    assert.equal(await register(U1, hash("b")), "ok");
    assert.equal(await register(U1, hash("c")), "limit");
    assert.equal(await register(U1, hash("a")), "ok");
    assert.equal(await register(U2, hash("c")), "ok");
  });

  it("drops browsers not seen for 30 days", async () => {
    await db.exec(`update public.user_devices set last_seen = now() - interval '31 days' where user_id = '${U1}' and device_hash = '${hash("b")}'`);
    assert.equal(await register(U1, hash("c")), "ok");
  });

  it("treats a limit under 1 as no limit", async () => {
    for (const name of ["p", "q", "r", "s"]) assert.equal(await register(U2, hash(name), 0), "ok");
  });
});
