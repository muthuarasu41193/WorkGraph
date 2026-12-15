import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addUsers,
  dbWithMigration,
  failureAs,
  FEATURE_USAGE_STUB,
  FOUNDER_MIGRATION,
  freshDb,
  readRepoFile,
  U1,
  U2,
  U3,
} from "./helpers/db.ts";

describe("founder access migration", () => {
  it("runs, and runs a second time without error or duplicate seed rows", async () => {
    const db = await dbWithMigration();
    await db.exec(readRepoFile(FOUNDER_MIGRATION));
    const { rows } = await db.query<{ key: string }>("select key from public.features order by key");
    assert.deepEqual(
      rows.map((row) => row.key),
      ["ats_score", "cover_letter", "resume_report", "tailoring", "talent_intelligence"],
    );
  });

  it("has a rollback block and only additive statements", () => {
    const sql = readRepoFile(FOUNDER_MIGRATION);
    assert.match(sql, /^-- Rollback/);
    const code = sql
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n");
    assert.doesNotMatch(code, /\bdrop\s+(table|column|function)\b/i);
    assert.doesNotMatch(code, /\balter\s+table\s+\S+\s+(drop|rename)/i);
  });

  it("the run-now bundle contains the migration and the founder seed placeholder", () => {
    const bundle = readRepoFile("supabase/founder-panel-run-now.sql");
    const sql = readRepoFile(FOUNDER_MIGRATION);
    assert.ok(bundle.includes(sql.trim()));
    assert.match(bundle, /YOUR_LOGIN_EMAIL/);
    assert.doesNotMatch(bundle, /@(gmail|outlook|yahoo|hotmail)\./i);
  });

  it("the run-now bundle is repeatable and seeds a founder from the email placeholder", async () => {
    const db = await freshDb();
    await db.exec(FEATURE_USAGE_STUB);
    // Stand-in for the real profiles table (the phase 3 part of the bundle adds an index on it).
    await db.exec("create table public.profiles (id uuid primary key references auth.users (id), created_at timestamptz not null default now())");
    await db.exec(`insert into auth.users (id, email) values ('${U1}', 'YOUR_LOGIN_EMAIL')`);
    const bundle = readRepoFile("supabase/founder-panel-run-now.sql");
    await db.exec(bundle);
    await db.exec(bundle);
    const { rows } = await db.query<{ user_id: string; role: string }>(
      "select user_id, role from public.staff_roles",
    );
    assert.deepEqual(rows, [{ user_id: U1, role: "founder" }]);
  });
});

describe("founder access: who can write", () => {
  it("ordinary users and anonymous visitors cannot read or write any of the new tables", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    const statements = [
      `insert into public.staff_roles (user_id, role) values ('${U1}', 'founder')`,
      `insert into public.account_status (user_id, status) values ('${U1}', 'suspended')`,
      `insert into public.features (key, name) values ('free_pass', 'Free')`,
      `insert into public.access_grants (user_id, kind, scope_type, scope_key) values ('${U1}', 'allow', 'feature', 'cover_letter')`,
      `insert into public.admin_audit_log (actor_id, action) values ('${U1}', 'x')`,
      `select * from public.staff_roles`,
      `select * from public.access_grants`,
    ];
    for (const role of ["authenticated", "anon"]) {
      for (const sql of statements) {
        const failure = await failureAs(db, role, sql);
        assert.match(failure ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("service_role can write roles, grants, status and audit entries", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    const sql = `
      insert into public.staff_roles (user_id, role, granted_by) values ('${U1}', 'founder', '${U1}');
      insert into public.account_status (user_id, status, reason) values ('${U2}', 'suspended', 'abuse');
      insert into public.access_grants (user_id, kind, scope_type, scope_key, reason)
        values ('${U2}', 'allow', 'feature', 'cover_letter', 'beta tester');
      insert into public.admin_audit_log (actor_id, action, target_user_id, details)
        values ('${U1}', 'grant_feature', '${U2}', '{"feature":"cover_letter"}');`;
    assert.equal(await failureAs(db, "service_role", sql), null);
  });

  it("rejects invalid values", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    for (const sql of [
      `insert into public.staff_roles (user_id, role) values ('${U1}', 'owner')`,
      `insert into public.account_status (user_id, status) values ('${U1}', 'banned')`,
      `insert into public.access_grants (user_id, kind, scope_type, scope_key) values ('${U1}', 'maybe', 'feature', 'x')`,
      `insert into public.access_grants (user_id, kind, scope_type, scope_key) values ('${U1}', 'allow', 'everything', 'x')`,
      `insert into public.features (key, name) values ('Bad Key!', 'x')`,
      `insert into public.admin_audit_log (actor_id, action, details) values ('${U1}', 'x', '[]')`,
    ]) {
      assert.match((await failureAs(db, "service_role", sql)) ?? "", /violates check constraint/i, sql);
    }
  });
});

describe("founder access: last founder lock", () => {
  it("blocks removing or demoting the only founder", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    await db.exec(`insert into public.staff_roles (user_id, role) values ('${U1}', 'founder'), ('${U2}', 'admin')`);
    const removal = await failureAs(db, "service_role", `delete from public.staff_roles where user_id = '${U1}'`);
    assert.match(removal ?? "", /last_founder_locked/);
    const demotion = await failureAs(
      db,
      "service_role",
      `update public.staff_roles set role = 'admin' where user_id = '${U1}'`,
    );
    assert.match(demotion ?? "", /last_founder_locked/);
    const { rows } = await db.query("select 1 from public.staff_roles where role = 'founder'");
    assert.equal(rows.length, 1);
  });

  it("allows removing one founder while another remains, but not both in one statement", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    await db.exec(`insert into public.staff_roles (user_id, role) values ('${U1}', 'founder'), ('${U2}', 'founder')`);
    const both = await failureAs(db, "service_role", `delete from public.staff_roles where role = 'founder'`);
    assert.match(both ?? "", /last_founder_locked/);
    assert.equal(await failureAs(db, "service_role", `delete from public.staff_roles where user_id = '${U1}'`), null);
    const last = await failureAs(db, "service_role", `delete from public.staff_roles where user_id = '${U2}'`);
    assert.match(last ?? "", /last_founder_locked/);
  });

  it("blocks removing the founder's login (cascade) and lets other staff change freely", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    await db.exec(`insert into public.staff_roles (user_id, role) values ('${U1}', 'founder'), ('${U3}', 'support')`);
    const cascade = await failureAs(db, "postgres", `delete from auth.users where id = '${U1}'`);
    assert.match(cascade ?? "", /last_founder_locked/);
    assert.equal(
      await failureAs(db, "service_role", `update public.staff_roles set role = 'admin' where user_id = '${U3}'`),
      null,
    );
    assert.equal(await failureAs(db, "service_role", `delete from public.staff_roles where user_id = '${U3}'`), null);
  });
});

describe("founder access: audit log is append only", () => {
  it("cannot be updated, removed from or truncated, even by service_role or the owner", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    await db.exec(`insert into public.admin_audit_log (actor_id, action) values ('${U1}', 'suspend')`);
    for (const role of ["service_role", "postgres"]) {
      for (const sql of [
        `update public.admin_audit_log set action = 'edited'`,
        `delete from public.admin_audit_log`,
        `truncate public.admin_audit_log`,
      ]) {
        const failure = await failureAs(db, role, sql);
        assert.match(failure ?? "", /audit_log_append_only|permission denied/, `${role}: ${sql}`);
      }
    }
    const { rows } = await db.query<{ action: string }>("select action from public.admin_audit_log");
    assert.deepEqual(rows, [{ action: "suspend" }]);
  });

  it("survives the person it is about being removed (no foreign key to users)", async () => {
    const db = await dbWithMigration();
    await addUsers(db);
    await db.exec(`insert into public.admin_audit_log (actor_id, action, target_user_id) values ('${U1}', 'x', '${U2}')`);
    await db.exec(`delete from auth.users where id = '${U2}'`);
    const { rows } = await db.query("select 1 from public.admin_audit_log");
    assert.equal(rows.length, 1);
  });
});
