/** Who can read a seller's account id, checked in a real Postgres (PGlite). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const root = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const migration = (name: string) => read(`supabase/migrations/${name}.sql`);

const FIX = "20261231210000_vault_hide_seller_id";

/** The migrations the live database has, in order. */
const BEFORE = [
  "20260602140000_vault_experiences",
  "20260819100000_p0_security_hardening",
  "20261113120000_vault_milestone_b_relevance_trust",
  "20261114120000_vault_milestone_v4_buyer_assessment",
  "20261211120000_vault_guide_reactions",
  "20261212120000_vault_guide_resources",
  "20261213120000_vault_lock_paid_body",
  "20261228120000_vault_protect_columns",
  "20261231160000_vault_guide_studio",
  "20261231170000_vault_guide_facts",
  "20261231190000_vault_seller_payouts",
];

const SELLER = "00000000-0000-0000-0000-000000000001";
const BUYER = "00000000-0000-0000-0000-000000000002";
const PAID = "10000000-0000-0000-0000-000000000001";
const FREE = "10000000-0000-0000-0000-000000000002";
const DRAFT = "10000000-0000-0000-0000-000000000003";
const PURCHASE = "20000000-0000-0000-0000-000000000001";

/** The parts of a Supabase project the migrations lean on. */
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql
    as $$ select string_to_array(name, '/') $$;
  create table public.profiles (id uuid primary key, resume_url text, resume_storage_path text);
  create table public.payments (provider_payment_id text, status text);
  create table public.product_events (event text);
  create table public.admin_audit_log (actor_id uuid, action text, target_user_id uuid, details jsonb);
`;

const SEED = `
  insert into auth.users values ('${SELLER}'), ('${BUYER}');
  insert into public.vault_experiences (id, seller_id, company, price_inr, status) values
    ('${PAID}', '${SELLER}', 'Acme', 499, 'published'),
    ('${FREE}', '${SELLER}', 'Globex', 199, 'published'),
    ('${DRAFT}', '${SELLER}', 'Initech', 499, 'draft');
  -- A free guide from before the price bands.
  alter table public.vault_experiences disable trigger vault_experiences_price_band;
  update public.vault_experiences set price_inr = 0 where id = '${FREE}';
  alter table public.vault_experiences enable trigger vault_experiences_price_band;
  insert into public.vault_purchases (id, experience_id, buyer_id, amount_inr, payment_status)
    values ('${PURCHASE}', '${PAID}', '${BUYER}', 499, 'verified');
  insert into public.vault_refund_requests (experience_id, buyer_id, purchase_id, reason)
    values ('${PAID}', '${BUYER}', '${PURCHASE}', 'materially_misrepresented');
  insert into public.vault_guide_resources (experience_id, seller_id) values ('${FREE}', '${SELLER}');
`;

type Role = "anon" | "authenticated" | "service_role";

async function database(withFix: boolean) {
  const db = new PGlite();
  await db.exec(SUPABASE);
  for (const name of BEFORE) await db.exec(migration(name));
  await db.exec(SEED);
  if (withFix) {
    await db.exec(migration(FIX));
    await db.exec(migration(FIX)); // safe to run again
  }
  return db;
}

async function as(db: PGlite, role: Role, user: string, sql: string) {
  await db.exec(`set request.uid = '${user}'; set role ${role}`);
  try {
    return await db.query<Record<string, unknown>>(sql);
  } finally {
    await db.exec("reset role");
  }
}

describe("before the fix", () => {
  let db: PGlite;
  before(async () => {
    db = await database(false);
  });
  after(() => db.close());

  it("anyone can read the seller's account id from a published guide", async () => {
    const { rows } = await as(db, "anon", "", `select seller_id from public.vault_experiences where id = '${PAID}'`);
    assert.equal(rows[0].seller_id, SELLER);
  });

  it("any signed-in user can read it from a free guide's links", async () => {
    const { rows } = await as(db, "authenticated", BUYER, "select seller_id from public.vault_guide_resources");
    assert.equal(rows[0].seller_id, SELLER);
  });
});

describe("after the fix", () => {
  let db: PGlite;
  before(async () => {
    db = await database(true);
  });
  after(() => db.close());

  const seller = (sql: string) => as(db, "authenticated", SELLER, sql);
  const buyer = (sql: string) => as(db, "authenticated", BUYER, sql);

  it("hides the account id from visitors and signed-in users", async () => {
    for (const table of ["vault_experiences", "vault_guide_resources"]) {
      await assert.rejects(as(db, "anon", "", `select seller_id from public.${table}`), /permission denied/);
      await assert.rejects(buyer(`select seller_id from public.${table}`), /permission denied/);
      // Filtering on it would confirm a guess.
      await assert.rejects(buyer(`select 1 from public.${table} where seller_id = '${SELLER}'`), /permission denied/);
    }
  });

  it("keeps published guides public and the paid text locked", async () => {
    const { rows } = await as(db, "anon", "", "select id, company, price_inr, city from public.vault_experiences");
    assert.equal(rows.length, 2);
    await assert.rejects(as(db, "anon", "", "select questions_html from public.vault_experiences"), /permission denied/);
  });

  it("still shows a seller their own drafts, and nobody else's", async () => {
    assert.equal((await seller("select id from public.vault_experiences where status = 'draft'")).rows.length, 1);
    assert.equal((await buyer("select id from public.vault_experiences where status = 'draft'")).rows.length, 0);
  });

  it("lets a seller save and add guides without reading the id back", async () => {
    await seller(`update public.vault_experiences set company = 'Initrode' where id = '${DRAFT}' returning id`);
    const added = await seller(
      `insert into public.vault_experiences (seller_id, company) values ('${SELLER}', 'Hooli') returning id, company`,
    );
    assert.equal(added.rows.length, 1);
    const other = await buyer(`update public.vault_experiences set company = 'x' where id = '${DRAFT}' returning id`);
    assert.equal(other.rows.length, 0);
  });

  it("shows sales and refund requests to the seller and the buyer", async () => {
    for (const who of [seller, buyer]) {
      assert.equal((await who("select id from public.vault_purchases")).rows.length, 1);
      assert.equal((await who("select id from public.vault_refund_requests")).rows.length, 1);
    }
    const reply = await seller("update public.vault_refund_requests set contributor_response = 'ok' returning id");
    assert.equal(reply.rows.length, 1);
  });

  it("takes a helpful vote from a reader but not from the seller", async () => {
    const vote = (user: string) =>
      `insert into public.vault_guide_helpful (experience_id, user_id) values ('${PAID}', '${user}')`;
    await buyer(vote(BUYER));
    await assert.rejects(seller(vote(SELLER)), /row-level security/);
  });

  it("lets a seller add and change links, and a reader open them", async () => {
    await seller(
      `insert into public.vault_guide_resources (experience_id, seller_id, links) values ('${PAID}', '${SELLER}', '[]')`,
    );
    const changed = await seller(
      `update public.vault_guide_resources set links = '[{"title":"a"}]', updated_at = now()
       where experience_id = '${PAID}' returning experience_id`,
    );
    assert.equal(changed.rows.length, 1);
    assert.equal((await buyer("select links from public.vault_guide_resources")).rows.length, 2);
    await assert.rejects(
      buyer(`insert into public.vault_guide_resources (experience_id, seller_id) values ('${DRAFT}', '${BUYER}')`),
      /row-level security/,
    );
  });

  it("keeps the id readable by the server", async () => {
    const { rows } = await as(
      db,
      "service_role",
      "",
      `select seller_id from public.vault_experiences where id = '${PAID}'`,
    );
    assert.equal(rows[0].seller_id, SELLER);
  });

  it("shows as applied in verify-live-schema.sql", async () => {
    const { rows } = await db.query<{ check_name: string; status: string }>(read("supabase/verify-live-schema.sql"));
    const hidden = rows.filter((row) => row.check_name.startsWith("seller id hidden"));
    assert.equal(hidden.length, 4);
    assert.deepEqual(hidden.filter((row) => row.status !== "ok"), []);
  });

  it("does not offer the ownership check to visitors", async () => {
    await assert.rejects(as(db, "anon", "", `select public.vault_owns_guide('${PAID}')`), /permission denied/);
  });
});

describe("the SQL to paste", () => {
  it("holds the migration whole", () => {
    assert.ok(read("supabase/vault-page-run-now.sql").includes(migration(FIX).trim()));
  });
});
