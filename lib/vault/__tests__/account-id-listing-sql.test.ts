/** Ways to list users' account ids, checked in a real Postgres (PGlite). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const root = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const migration = (name: string) => read(`supabase/migrations/${name}.sql`);

const FIX = "20261231230000_hide_listed_account_ids";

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
  "20261231210000_vault_hide_seller_id",
];

/** Only the photo rules: the rest of that migration builds the profiles table. */
const AVATAR_POLICIES = (
  migration("20260519120000_profiles_auth").match(/(drop|create) policy (if exists )?"avatars_[^;]*;/g) ?? []
).join("\n");

const SELLER = "00000000-0000-0000-0000-000000000001";
const BUYER = "00000000-0000-0000-0000-000000000002";
const OTHER = "00000000-0000-0000-0000-000000000003";
const GUIDE = "10000000-0000-0000-0000-000000000001";
const PURCHASE = "20000000-0000-0000-0000-000000000001";
const OTHER_PURCHASE = "20000000-0000-0000-0000-000000000002";
const REVIEW = "30000000-0000-0000-0000-000000000001";

/** What lib/vault-server.ts asks for. */
const COLUMNS = "id, experience_id, rating, comment, created_at, updated_at, hidden_at";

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
  create table storage.objects (bucket_id text, name text, unique (bucket_id, name));
  create function storage.foldername(name text) returns text[] language sql
    as $$ select string_to_array(name, '/') $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated, service_role;
  alter table storage.objects enable row level security;
  create table public.profiles (id uuid primary key, resume_url text, resume_storage_path text);
  create table public.payments (provider_payment_id text, status text);
  create table public.product_events (event text);
  create table public.admin_audit_log (actor_id uuid, action text, target_user_id uuid, details jsonb);
`;

const SEED = `
  insert into auth.users values ('${SELLER}'), ('${BUYER}'), ('${OTHER}');
  insert into public.vault_experiences (id, seller_id, company, price_inr, status)
    values ('${GUIDE}', '${SELLER}', 'Acme', 499, 'published');
  insert into public.vault_purchases (id, experience_id, buyer_id, amount_inr, payment_status) values
    ('${PURCHASE}', '${GUIDE}', '${BUYER}', 499, 'verified'),
    ('${OTHER_PURCHASE}', '${GUIDE}', '${OTHER}', 499, 'verified');
  insert into public.vault_reviews (id, experience_id, user_id, purchase_id, rating)
    values ('${REVIEW}', '${GUIDE}', '${BUYER}', '${PURCHASE}', 4);
  insert into storage.objects values ('avatars', '${BUYER}/avatar.jpg'), ('avatars', '${OTHER}/avatar.jpg');
`;

type Role = "anon" | "authenticated" | "service_role";

async function database(withFix: boolean) {
  const db = new PGlite();
  await db.exec(SUPABASE);
  for (const name of BEFORE) await db.exec(migration(name));
  await db.exec(AVATAR_POLICIES);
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

const listPhotos = "select name from storage.objects where bucket_id = 'avatars' order by name";
/** What the storage server does for an upload with "upsert". */
const upload = (user: string) =>
  `insert into storage.objects values ('avatars', '${user}/avatar.jpg')
   on conflict (bucket_id, name) do update set name = excluded.name returning name`;

/** The app's own queries, which have to work whether or not the SQL has been run. */
function appStillWorks(db: () => PGlite) {
  it("lists reviews for visitors and signed-in users", async () => {
    for (const [role, user] of [["anon", ""], ["authenticated", OTHER]] as const) {
      const { rows } = await as(db(), role, user, `select ${COLUMNS} from public.vault_reviews`);
      assert.ok(rows.length >= 1);
    }
  });

  it("lets a buyer write, change and delete their own review only", async () => {
    const added = await as(
      db(),
      "authenticated",
      OTHER,
      `insert into public.vault_reviews (experience_id, user_id, purchase_id, rating)
       values ('${GUIDE}', '${OTHER}', '${OTHER_PURCHASE}', 5) returning ${COLUMNS}`,
    );
    const id = String(added.rows[0].id);
    const change = `update public.vault_reviews set rating = 3, comment = 'ok' where id = '${id}' returning ${COLUMNS}`;
    const remove = `delete from public.vault_reviews where id = '${id}' returning id`;
    assert.equal((await as(db(), "authenticated", BUYER, change)).rows.length, 0);
    assert.equal((await as(db(), "authenticated", BUYER, remove)).rows.length, 0);
    assert.equal((await as(db(), "authenticated", OTHER, change)).rows.length, 1);
    assert.equal((await as(db(), "authenticated", OTHER, remove)).rows.length, 1);
  });

  it("lets a user upload and replace their own photo, and nobody else's", async () => {
    await as(db(), "authenticated", SELLER, upload(SELLER)); // first upload
    await as(db(), "authenticated", SELLER, upload(SELLER)); // replace
    await assert.rejects(as(db(), "authenticated", BUYER, upload(SELLER)), /row-level security/);
  });

  it("lets the server find whose review it is", async () => {
    const { rows } = await as(
      db(),
      "service_role",
      "",
      `select id from public.vault_reviews where experience_id = '${GUIDE}' and user_id = '${BUYER}'`,
    );
    assert.deepEqual(rows, [{ id: REVIEW }]);
  });
}

describe("before the fix", () => {
  let db: PGlite;
  before(async () => {
    db = await database(false);
  });
  after(() => db.close());

  it("anyone can read reviewers' account ids", async () => {
    const { rows } = await as(db, "anon", "", "select user_id from public.vault_reviews");
    assert.equal(rows[0].user_id, BUYER);
  });

  it("anyone can list every photo folder", async () => {
    assert.equal((await as(db, "anon", "", listPhotos)).rows.length, 2);
  });

  appStillWorks(() => db);
});

describe("after the fix", () => {
  let db: PGlite;
  before(async () => {
    db = await database(true);
  });
  after(() => db.close());

  // A seller reads buyer_id beside each sale's id, so purchase_id would name the reviewer.
  it("hides what names a reviewer or moderator, also from filters", async () => {
    for (const column of ["user_id", "hidden_by", "purchase_id"]) {
      for (const [role, user] of [["anon", ""], ["authenticated", BUYER]] as const) {
        await assert.rejects(as(db, role, user, `select ${column} from public.vault_reviews`), /permission denied/);
        await assert.rejects(
          as(db, role, user, `select 1 from public.vault_reviews where ${column} = '${BUYER}'`),
          /permission denied/,
        );
      }
    }
    await assert.rejects(as(db, "anon", "", "select * from public.vault_reviews"), /permission denied/);
  });

  it("keeps hidden reviews to their author", async () => {
    await db.exec(`update public.vault_reviews set hidden_at = now() where id = '${REVIEW}'`);
    const select = `select id from public.vault_reviews where id = '${REVIEW}'`;
    assert.equal((await as(db, "anon", "", select)).rows.length, 0);
    assert.equal((await as(db, "authenticated", OTHER, select)).rows.length, 0);
    assert.equal((await as(db, "authenticated", BUYER, select)).rows.length, 1);
    await db.exec(`update public.vault_reviews set hidden_at = null where id = '${REVIEW}'`);
  });

  it("lists no photo folders to visitors, and only their own to a signed-in user", async () => {
    assert.equal((await as(db, "anon", "", listPhotos)).rows.length, 0);
    assert.deepEqual((await as(db, "authenticated", BUYER, listPhotos)).rows, [{ name: `${BUYER}/avatar.jpg` }]);
  });

  it("shows as applied in verify-live-schema.sql", async () => {
    const { rows } = await db.query<{ check_name: string; status: string }>(read("supabase/verify-live-schema.sql"));
    const mine = rows.filter((row) => /^(review ids hidden|photo )/.test(row.check_name));
    assert.equal(mine.length, 8);
    assert.deepEqual(mine.filter((row) => row.status !== "ok"), []);
  });

  appStillWorks(() => db);
});

describe("the SQL to paste", () => {
  it("holds the migration whole", () => {
    assert.ok(read("supabase/vault-page-run-now.sql").includes(migration(FIX).trim()));
  });
});
