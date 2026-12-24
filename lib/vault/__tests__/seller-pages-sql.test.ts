/** The seller page table and its name check in a real Postgres (PGlite). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { ALLOWED_NAMES, REFUSED_NAMES } from "./display-name-cases";

const root = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const MIGRATION = "supabase/migrations/20261231200000_vault_seller_pages.sql";
const SELLER = "00000000-0000-0000-0000-000000000001";

const SETUP = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  insert into auth.users values ('${SELLER}');
`;

describe("seller pages in Postgres", () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SETUP);
    await db.exec(read(MIGRATION));
    await db.exec(read(MIGRATION));
  });

  after(() => db.close());

  async function as(role: "anon" | "authenticated" | "service_role", sql: string, params: unknown[] = []) {
    await db.exec(`set role ${role}`);
    try {
      return await db.query(sql, params);
    } finally {
      await db.exec("reset role");
    }
  }

  const save = (name: string) =>
    as(
      "service_role",
      `insert into public.vault_seller_profiles (seller_id, display_name, show_page)
       values ('${SELLER}', $1, true)
       on conflict (seller_id) do update set display_name = excluded.display_name`,
      [name],
    );

  it("lets no visitor or signed-in user read or write it", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await assert.rejects(as(role, "select * from public.vault_seller_profiles"), /permission denied/);
      await assert.rejects(as(role, "delete from public.vault_seller_profiles"), /permission denied/);
    }
    const { rows } = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where relname = 'vault_seller_profiles'",
    );
    assert.equal(rows[0].relrowsecurity, true);
  });

  it("refuses the names the app refuses", async () => {
    for (const name of REFUSED_NAMES.filter((n) => !/[ｗ]/.test(n))) {
      await assert.rejects(save(name), /check/, JSON.stringify(name));
    }
    await assert.rejects(save("ｗｗｗ ravi"), /check/);
  });

  it("keeps ordinary names", async () => {
    for (const name of ALLOWED_NAMES) await save(name);
  });

  it("gives each page its own id, not the account id", async () => {
    await save("Ravi");
    const { rows } = await db.query<{ public_id: string; hidden_at: unknown }>(
      "select public_id, hidden_at from public.vault_seller_profiles",
    );
    assert.notEqual(rows[0].public_id, SELLER);
    assert.equal(rows[0].hidden_at, null);
  });

  it("is off unless the seller says otherwise", async () => {
    await db.exec("delete from public.vault_seller_profiles");
    await db.exec(`insert into public.vault_seller_profiles (seller_id, display_name) values ('${SELLER}', 'Ravi')`);
    const { rows } = await db.query<{ show_page: boolean }>("select show_page from public.vault_seller_profiles");
    assert.equal(rows[0].show_page, false);
  });

  it("is repeated in the run-now file", () => {
    assert.ok(read("supabase/vault-page-run-now.sql").includes(read(MIGRATION)));
  });
});
