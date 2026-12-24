/** The guide facts migration in a real Postgres (PGlite): what a seller and a visitor can do. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { VAULT_FACT_COLUMNS } from "../guide-body";
import { APPLIED_VIA, INTERVIEW_MODES } from "../required-fields";

const root = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const MIGRATION = "supabase/migrations/20261231170000_vault_guide_facts.sql";

// The earlier migrations grant columns one by one, so only the row id is given here.
const SETUP = `
  create role anon; create role authenticated; create role service_role;
  create table public.vault_experiences (id serial primary key, company text);
  grant select (id) on public.vault_experiences to anon, authenticated;
  grant usage on sequence public.vault_experiences_id_seq to authenticated;
  insert into public.vault_experiences (company) values ('Published before');
`;

describe("guide facts in Postgres", () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SETUP);
    await db.exec(read(MIGRATION));
    await db.exec(read(MIGRATION)); // safe to run again
  });

  after(() => db.close());

  async function as(role: "anon" | "authenticated", sql: string) {
    await db.exec(`set role ${role}`);
    try {
      return await db.query(sql);
    } finally {
      await db.exec("reset role");
    }
  }

  it("lets visitors read, and sellers write, every new column", async () => {
    const list = VAULT_FACT_COLUMNS.join(",");
    await as("anon", `select ${list} from public.vault_experiences`);
    await as("authenticated", `insert into public.vault_experiences (${list}) values (3, 'online', 'Pune', 'referral', 2)`);
    await as("authenticated", "update public.vault_experiences set city = 'Remote', experience_years = 0 where id = 1");
    await assert.rejects(as("anon", "update public.vault_experiences set city = 'x'"), /permission denied/);
  });

  it("accepts every choice the app offers", async () => {
    for (const mode of INTERVIEW_MODES) await as("authenticated", `update public.vault_experiences set interview_mode = '${mode}'`);
    for (const via of APPLIED_VIA) await as("authenticated", `update public.vault_experiences set applied_via = '${via}'`);
  });

  it("refuses bad values written around the server", async () => {
    for (const change of [
      "experience_years = 51",
      "process_weeks = -1",
      "interview_mode = 'phone'",
      "applied_via = 'bribe'",
      "city = 'me@example.com'",
      "city = 'call 9876543210'",
      "city = 'example.com/me'",
      "city = 'www.example'",
      "city = E'mysite\\u034F.com'",
      "city = E't\\uFE0F.me'",
      "city = 'साइटे.com'",
      `city = '${"a".repeat(61)}'`,
    ]) {
      await assert.rejects(as("authenticated", `update public.vault_experiences set ${change}`), /check/, change);
    }
    await as("authenticated", "update public.vault_experiences set city = 'St. Louis'");
  });

  it("shows up as applied in verify-live-schema.sql, and is in the run-now file", async () => {
    const { rows } = await db.query<{ check_name: string; status: string }>(read("supabase/verify-live-schema.sql"));
    const facts = rows.filter((row) => row.check_name.startsWith("guide facts"));
    assert.equal(facts.length, VAULT_FACT_COLUMNS.length);
    assert.deepEqual(facts.filter((row) => row.status !== "ok"), []);
    assert.ok(read("supabase/vault-page-run-now.sql").includes(read(MIGRATION)));
  });
});
