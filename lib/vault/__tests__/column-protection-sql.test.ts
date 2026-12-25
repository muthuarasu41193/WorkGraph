/**
 * The two vault access migrations, run in a real Postgres (PGlite, in memory):
 * what a signed-in seller and a visitor can actually read and write afterwards.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { VAULT_BODY_COLUMNS, VAULT_ROW_SELECT, VAULT_SERVER_COLUMNS } from "../guide-body";

const root = join(import.meta.dirname, "../../..");
const MIGRATIONS = [
  "20261213120000_vault_lock_paid_body.sql",
  "20261228120000_vault_protect_columns.sql",
  "20261231120000_vault_publish_server_only.sql",
];

const SERVER_ONLY = ["removed_at", "view_count", "sales_count", "avg_rating"];

/** Supabase starts every new public table with full rights for these roles. */
function setup(): string {
  const columns = [...VAULT_ROW_SELECT.split(","), ...VAULT_SERVER_COLUMNS]
    .map((name) => `${name} text`)
    .join(", ");
  return `
    create role anon;
    create role authenticated;
    create table public.vault_experiences (${columns});
    grant all on public.vault_experiences to anon, authenticated;
    insert into public.vault_experiences (id, company, removed_at, questions_html)
      values ('g1', 'Acme', 'taken down', 'paid text');
  `;
}

describe("vault_experiences rights in Postgres", () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(setup());
    for (const name of MIGRATIONS) {
      const sql = readFileSync(join(root, "supabase/migrations", name), "utf8");
      await db.exec(sql);
      await db.exec(sql); // safe to run again
    }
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

  it("refuses a seller undoing a takedown or setting counts and ratings", async () => {
    for (const column of SERVER_ONLY) {
      await assert.rejects(
        as("authenticated", `update public.vault_experiences set ${column} = null`),
        /permission denied/,
        `update ${column}`,
      );
      await assert.rejects(
        as("authenticated", `insert into public.vault_experiences (${column}) values ('9')`),
        /permission denied/,
        `insert ${column}`,
      );
    }
  });

  it("refuses moving a guide to another seller, and any write by a visitor", async () => {
    await assert.rejects(
      as("authenticated", "update public.vault_experiences set seller_id = 'other'"),
      /permission denied/,
    );
    await assert.rejects(as("anon", "update public.vault_experiences set company = 'x'"), /permission denied/);
  });

  it("still lets a seller edit their guide fields", async () => {
    await as("authenticated", "update public.vault_experiences set company = 'Acme Ltd' where id = 'g1'");
  });

  it("refuses publishing or signing the promise around the server", async () => {
    for (const sql of [
      "update public.vault_experiences set status = 'published' where id = 'g1'",
      "update public.vault_experiences set published_at = 'now' where id = 'g1'",
      "update public.vault_experiences set attestation_accepted_at = 'now' where id = 'g1'",
      "insert into public.vault_experiences (status) values ('published')",
    ]) {
      await assert.rejects(as("authenticated", sql), /only the server/, sql);
    }
  });

  it("still lets a seller draft and archive, and the server publish", async () => {
    await as("authenticated", "insert into public.vault_experiences (company, status) values ('New', 'draft')");
    await db.exec("update public.vault_experiences set status = 'published' where company = 'New'");
    await as("authenticated", "update public.vault_experiences set company = 'B' where company = 'New'");
    await as("authenticated", "update public.vault_experiences set status = 'archived' where company = 'B'");
  });

  it("shows up as applied in verify-live-schema.sql", async () => {
    const sql = readFileSync(join(root, "supabase/verify-live-schema.sql"), "utf8");
    const { rows } = await db.query<{ check_name: string; status: string }>(sql);
    const vault = rows.filter((row) => row.check_name.startsWith("vault "));
    assert.equal(vault.length, 15);
    assert.deepEqual(vault.filter((row) => row.status !== "ok"), []);
  });

  it("never lets a visitor or user read the paid text", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      for (const column of VAULT_BODY_COLUMNS) {
        await assert.rejects(
          as(role, `select ${column} from public.vault_experiences`),
          /permission denied/,
          `${role} ${column}`,
        );
      }
      await as(role, `select ${VAULT_ROW_SELECT} from public.vault_experiences`);
    }
  });
});
