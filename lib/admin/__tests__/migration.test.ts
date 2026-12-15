import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addUsers, ADMIN_MIGRATION, adminDb, failureAs, readRepoFile, U1, U2 } from "./helpers/db.ts";

describe("admin panel migration", () => {
  it("runs a second time without error", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(ADMIN_MIGRATION));
  });

  it("has a rollback block and only additive statements", () => {
    const sql = readRepoFile(ADMIN_MIGRATION);
    assert.match(sql, /^-- Rollback/);
    const code = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");
    assert.doesNotMatch(code, /\bdrop\s+(table|column|function)\b/i);
    assert.doesNotMatch(code, /\balter\s+table\s+\S+\s+(drop|rename)/i);
    assert.doesNotMatch(code, /\bupdate\s+public\./i);
  });

  it("the run-now bundle contains it before the founder seed, which stays last", () => {
    const bundle = readRepoFile("supabase/founder-panel-run-now.sql");
    const sql = readRepoFile(ADMIN_MIGRATION).trim();
    assert.ok(bundle.includes(sql));
    assert.ok(bundle.indexOf(sql) < bundle.indexOf("FOUNDER SEEDING"));
    assert.ok(bundle.indexOf("FOUNDER SEEDING") < bundle.lastIndexOf("commit;"));
    const ai = readRepoFile("supabase/migrations/20261221120000_ai_limits_and_cost.sql").trim();
    assert.ok(bundle.indexOf(ai) < bundle.indexOf(sql));
  });

  it("ordinary users and anonymous visitors cannot read or write notes", async () => {
    const db = await adminDb();
    await addUsers(db);
    for (const role of ["authenticated", "anon"]) {
      for (const sql of [
        "select * from public.admin_notes",
        `insert into public.admin_notes (user_id, author_id, body) values ('${U1}', '${U2}', 'x')`,
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("service_role can add and read notes but not edit them", async () => {
    const db = await adminDb();
    await addUsers(db);
    const insert = `insert into public.admin_notes (user_id, author_id, body) values ('${U1}', '${U2}', 'called about a refund')`;
    assert.equal(await failureAs(db, "service_role", insert), null);
    assert.equal(await failureAs(db, "service_role", "select * from public.admin_notes"), null);
    assert.match((await failureAs(db, "service_role", "update public.admin_notes set body = 'x'")) ?? "", /permission denied/i);
  });

  it("rejects empty and oversized notes", async () => {
    const db = await adminDb();
    await addUsers(db);
    for (const body of ["", "x".repeat(2001)]) {
      const insert = `insert into public.admin_notes (user_id, author_id, body) values ('${U1}', '${U2}', '${body}')`;
      assert.match((await failureAs(db, "service_role", insert)) ?? "", /violates check constraint/i);
    }
  });

  it("notes go away with the user", async () => {
    const db = await adminDb();
    await addUsers(db);
    await db.exec(`insert into public.admin_notes (user_id, author_id, body) values ('${U1}', '${U2}', 'n')`);
    await db.exec(`delete from auth.users where id = '${U1}'`);
    const { rows } = await db.query("select * from public.admin_notes");
    assert.equal(rows.length, 0);
  });
});
