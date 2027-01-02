/** The daily view count table and function in a real Postgres (PGlite). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const root = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const MIGRATION = "supabase/migrations/20270104120000_vault_guide_views_daily.sql";
const RUN_NOW = "supabase/vault-views-run-now.sql";
const GUIDE = "00000000-0000-0000-0000-0000000000e1";

// Supabase grants everything on new tables and functions to the API roles by default.
const SETUP = `
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.vault_experiences (id uuid primary key);
  insert into public.vault_experiences values ('${GUIDE}');
`;

describe("daily guide views in Postgres", () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SETUP);
    // Twice, so running it again is safe.
    for (const file of [MIGRATION, RUN_NOW]) await db.exec(read(file));
  });

  after(() => db.close());

  async function as(role: "anon" | "authenticated" | "service_role", sql: string) {
    await db.exec(`set role ${role}`);
    try {
      return await db.query<Record<string, unknown>>(sql);
    } finally {
      await db.exec("reset role");
    }
  }

  it("keeps visitors and signed-in users out", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await assert.rejects(as(role, "select * from public.vault_guide_views_daily"), /permission denied/);
      await assert.rejects(as(role, `select public.record_vault_guide_view('${GUIDE}')`), /permission denied/);
    }
  });

  it("counts one row a guide a day, on India's date", async () => {
    await as("service_role", `select public.record_vault_guide_view('${GUIDE}')`);
    await as("service_role", `select public.record_vault_guide_view('${GUIDE}')`);
    const { rows } = await as(
      "service_role",
      "select views, day = (now() at time zone 'Asia/Kolkata')::date as today from public.vault_guide_views_daily",
    );
    assert.deepEqual(rows, [{ views: 2, today: true }]);
  });

  it("forgets a guide's views when the guide goes", async () => {
    await db.exec("delete from public.vault_experiences");
    const { rows } = await db.query("select * from public.vault_guide_views_daily");
    assert.equal(rows.length, 0);
  });

  it("has a run-now script with the same statements as the migration", () => {
    const code = (path: string) => read(path).replace(/^--.*$/gm, "").replace(/\s+/g, " ").trim();
    assert.equal(code(RUN_NOW), code(MIGRATION));
  });
});
