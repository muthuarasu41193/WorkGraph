/** The payout tables and the tighter city check in a real Postgres (PGlite). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { cityProblem } from "../required-fields";

const root = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const FACTS = "supabase/migrations/20261231170000_vault_guide_facts.sql";
const CITY = "supabase/migrations/20261231180000_vault_city_check.sql";
const PAYOUTS = "supabase/migrations/20261231190000_vault_seller_payouts.sql";

const SELLER = "00000000-0000-0000-0000-000000000001";
const OTHER = "00000000-0000-0000-0000-000000000002";
const GUIDE = "00000000-0000-0000-0000-0000000000e1";
const SALE_1 = "00000000-0000-0000-0000-0000000000a1";
const SALE_2 = "00000000-0000-0000-0000-0000000000a2";
const PENDING = "00000000-0000-0000-0000-0000000000a3";

// Supabase grants everything on new tables and functions to the API roles by default.
const SETUP = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create table public.vault_experiences (id uuid primary key, seller_id uuid);
  create table public.vault_purchases (id uuid primary key, experience_id uuid, payment_status text);
  grant select on public.vault_experiences, public.vault_purchases to service_role;
  insert into auth.users values ('${SELLER}'), ('${OTHER}');
  insert into public.vault_experiences values ('${GUIDE}', '${SELLER}');
  insert into public.vault_purchases values
    ('${SALE_1}', '${GUIDE}', 'verified'), ('${SALE_2}', '${GUIDE}', 'verified'), ('${PENDING}', '${GUIDE}', 'pending');
`;

const items = (...ids: string[]) =>
  JSON.stringify(ids.map((purchase_id) => ({ purchase_id, price_inr: 400, fee_inr: 100, keep_inr: 300 })));

const record = (seller: string, sales: string, deducted = 0, recovered = "") =>
  `select public.record_vault_payout('${seller}', '2026-12-20', 'UTR123', ${deducted}, '${OTHER}',
     '${sales}'::jsonb, '{${recovered}}'::uuid[])`;

describe("seller payouts in Postgres", () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SETUP);
    await db.exec(read(FACTS));
    // A city the old check let through, cleared by the tighter one.
    await db.exec(`update public.vault_experiences set city = 'ping me on telegram'`);
    for (const file of [CITY, PAYOUTS, CITY, PAYOUTS]) await db.exec(read(file));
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

  it("lets no visitor or signed-in user touch payout data or record a payout", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      for (const table of ["vault_seller_payout_details", "vault_payouts", "vault_payout_sales"]) {
        await assert.rejects(as(role, `select * from public.${table}`), /permission denied/);
        await assert.rejects(as(role, `delete from public.${table}`), /permission denied/);
      }
      await assert.rejects(as(role, record(SELLER, items(SALE_1))), /permission denied/);
    }
    const { rows } = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where relname in ('vault_seller_payout_details','vault_payouts','vault_payout_sales')",
    );
    assert.deepEqual(rows.map((row) => row.relrowsecurity), [true, true, true]);
  });

  it("keeps a bank account or a UPI ID, not half of each", async () => {
    const insert = (values: string) =>
      as(
        "service_role",
        `insert into public.vault_seller_payout_details
           (seller_id, legal_name, pan, method, upi_id, account_number, ifsc, rules_version, rules_accepted_at)
         values (${values}, '1', now())`,
      );
    await assert.rejects(insert(`'${SELLER}', 'Asha K', 'ABCPK1234F', 'bank', null, '123456789012', null`), /check/);
    await assert.rejects(insert(`'${SELLER}', 'Asha K', 'bad', 'upi', 'a@okbank', null, null`), /check/);
    await insert(`'${SELLER}', 'Asha K', 'ABCPK1234F', 'upi', 'a@okbank', null, null`);
  });

  it("refuses a sale that is not this seller's, or not paid for", async () => {
    await assert.rejects(as("service_role", record(OTHER, items(SALE_1))), /not payable/);
    await assert.rejects(as("service_role", record(SELLER, items(PENDING))), /not payable/);
    await assert.rejects(as("service_role", record(SELLER, "[]")), /not payable/);
  });

  it("records a payout once, and never pays a sale twice", async () => {
    await as("service_role", record(SELLER, items(SALE_1), 30));
    await assert.rejects(as("service_role", record(SELLER, items(SALE_2, SALE_1))), /unique|duplicate/);
    const { rows } = await as("service_role", "select amount_inr, deducted_inr from public.vault_payouts");
    assert.deepEqual(rows.map((row) => [Number(row.amount_inr), Number(row.deducted_inr)]), [[270, 30]]);
    const sales = await as("service_role", "select purchase_id from public.vault_payout_sales");
    assert.deepEqual(sales.rows.map((row) => row.purchase_id), [SALE_1]);
  });

  it("settles money owed back once", async () => {
    await assert.rejects(as("service_role", record(SELLER, items(SALE_2), 0, PENDING)), /not owed/);
    await as("service_role", record(SELLER, items(SALE_2), 30, SALE_1));
    const { rows } = await as(
      "service_role",
      `select recovered_payout_id is not null as done from public.vault_payout_sales where purchase_id = '${SALE_1}'`,
    );
    assert.equal(rows[0].done, true);
  });

  it("stops the browser writing purchases or deleting guides", async () => {
    await assert.rejects(
      as("authenticated", "insert into public.vault_purchases (id) values (gen_random_uuid())"),
      /permission denied/,
    );
    await assert.rejects(as("authenticated", "delete from public.vault_experiences"), /permission denied/);
  });

  it("clears and refuses cities the app would not show", async () => {
    const { rows } = await db.query<{ city: string }>("select city from public.vault_experiences");
    assert.equal(rows[0].city, "");
    const set = (city: string) =>
      db.query("update public.vault_experiences set city = $1", [city]);
    for (const city of [
      "ping me on telegram",
      "whats app me",
      "mysite dot com",
      "mysite . com",
      "mysite .in",
      "Pune ९८७६५४३२१०",
      "abc.shop",
      "me at yahoo com",
      "nine eight seven six five",
      "Pune!",
      "a+b",
      "handle#1",
    ]) {
      assert.ok(cityProblem(city), `app should refuse ${city}`);
      await assert.rejects(set(city), /check/, city);
    }
    for (const city of ["Remote", "St. Louis", "St.Louis", "मुंबई", "Navi Mumbai (Vashi)", "Coeur d'Alene"]) {
      assert.equal(cityProblem(city), null, `app should allow ${city}`);
      await set(city);
    }
  });

  it("is repeated in the run-now file", () => {
    const runNow = read("supabase/vault-page-run-now.sql");
    for (const file of [CITY, PAYOUTS]) assert.ok(runNow.includes(read(file)), file);
  });
});
