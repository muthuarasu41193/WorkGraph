/** The migration in a real Postgres: one row per address, a daily cap, and nothing public. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { failureAs, freshDb, readRepoFile } from "../../access/__tests__/helpers/db.ts";

const MIGRATION = "supabase/migrations/20261231220000_waitlist_contact.sql";
const lf = (text: string) => text.replace(/\r\n/g, "\n").trim();

async function call(db: PGlite, sql: string): Promise<string> {
  await db.exec("set role service_role");
  try {
    const { rows } = await db.query<{ result: { status: string } }>(`select ${sql} as result`);
    return rows[0].result.status;
  } finally {
    await db.exec("reset role");
  }
}
const join = (db: PGlite, email: string, cap = 500) =>
  call(db, `public.join_waitlist('${email}', 'waitlist', ${cap})`);
const count = async (db: PGlite, table: string) =>
  (await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0].n;

describe("waitlist and contact SQL", () => {
  let db: PGlite;
  before(async () => {
    db = await freshDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION)); // safe to run again
  });
  after(async () => {
    await db.close();
  });

  it("matches the file the owner pastes into Supabase", () => {
    assert.ok(lf(readRepoFile("supabase/waitlist-run-now.sql")).includes(lf(readRepoFile(MIGRATION))));
  });

  it("answers the same for a new and a repeated address", async () => {
    assert.equal(await join(db, "a@x.test"), "ok");
    assert.equal(await join(db, "a@x.test"), "ok");
    assert.equal(await count(db, "waitlist_signups"), 1);
  });

  it("stops at the daily cap, for listed and unlisted addresses alike", async () => {
    assert.equal(await join(db, "b@x.test", 1), "full");
    assert.equal(await join(db, "a@x.test", 1), "full");
  });

  it("saves a contact message and the waitlist choice together", async () => {
    const save = (wantsList: boolean, email: string) =>
      call(db, `public.save_contact_message('Asha', '${email}', 'general', 'I have a question.', ${wantsList}, 100)`);
    assert.equal(await save(false, "c@x.test"), "ok");
    assert.equal(await save(true, "d@x.test"), "ok");
    assert.equal(await count(db, "contact_messages"), 2);
    assert.equal(await count(db, "waitlist_signups"), 2);
  });

  it("stops at the total cap, however old the rows are", async () => {
    await db.exec(`insert into public.contact_messages (name, email, subject, message, created_at)
      select 'n', 'n@x.test', 'general', 'hello there', now() - interval '30 days' from generate_series(1, 2000)`);
    assert.equal(
      await call(db, "public.save_contact_message('n', 'e@x.test', 'general', 'hello there', false, 100)"),
      "full",
    );
  });

  it("gives the public roles no way to read or write", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [
        "select * from public.waitlist_signups",
        "insert into public.waitlist_signups (email, source) values ('z@x.test', 'waitlist')",
        "select * from public.contact_messages",
        "select public.join_waitlist('z@x.test', 'waitlist', 500)",
        "select public.save_contact_message('n', 'z@x.test', 'general', 'hello there', false, 100)",
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/, `${role}: ${sql}`);
      }
    }
  });
});
