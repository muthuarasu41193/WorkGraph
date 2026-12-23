/** The price band migration in a real Postgres (PGlite): what a seller can write. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { PRICE_BANDS, PROVEN_SELLER } from "../price-bands";

const root = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const MIGRATION = "supabase/migrations/20261231160000_vault_guide_studio.sql";

const SELLER = "00000000-0000-0000-0000-000000000001";
const PROVEN = "00000000-0000-0000-0000-000000000002";

const SETUP = `
  create role anon; create role authenticated; create role service_role;
  create table public.vault_experiences (
    id serial primary key, seller_id uuid, price_inr int not null default 499,
    status text not null default 'draft', view_count int not null default 0,
    rounds_data jsonb not null default '[]', questions_html text not null default '',
    tips_html text not null default '');
  create table public.vault_purchases (
    id serial primary key, experience_id int, buyer_id int, payment_status text, amount_inr int,
    payment_reference text);
  create table public.vault_reviews (
    id serial primary key, rating int, comment text, purchase_id int, user_id int, experience_id int,
    hidden_at timestamptz);
  create table public.vault_refund_requests (
    purchase_id int, status text, contributor_response text, contributor_responded_at timestamptz,
    updated_at timestamptz);
  create table public.payments (provider_payment_id text, status text);
  grant select, update on public.vault_reviews, public.vault_refund_requests to authenticated;
  grant select, insert, update on public.vault_experiences to authenticated;
  grant usage on sequence public.vault_experiences_id_seq to authenticated;
  -- Published before the bands existed.
  insert into public.vault_experiences (seller_id, price_inr, status)
    values ('${SELLER}', 4999, 'published');
  insert into public.vault_experiences (seller_id, price_inr, status)
    values ('${PROVEN}', 499, 'published');
  insert into public.vault_purchases (experience_id, buyer_id, payment_status, amount_inr, payment_reference)
    select 2, n, 'verified', 499, 'pay_' || n from generate_series(1, ${PROVEN_SELLER.minSales}) n;
  insert into public.vault_reviews (rating, purchase_id, user_id, experience_id)
    select case when n = 1 then 4 else 5 end, n, n, 2 from generate_series(1, ${PROVEN_SELLER.minRatings}) n;
`;

describe("price bands in Postgres", () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(SETUP);
    await db.exec(read(MIGRATION));
    await db.exec(read(MIGRATION)); // safe to run again
  });

  after(() => db.close());

  async function asSeller(sql: string) {
    await db.exec("set role authenticated");
    try {
      return await db.query(sql);
    } finally {
      await db.exec("reset role");
    }
  }

  const insert = (price: number, type: string, seller = SELLER) =>
    asSeller(
      `insert into public.vault_experiences (seller_id, price_inr, guide_type) values ('${seller}', ${price}, '${type}')`,
    );

  it("holds every band the server holds", async () => {
    for (const [type, { min, max }] of Object.entries(PRICE_BANDS)) {
      await insert(min, type);
      await insert(max, type);
      await assert.rejects(insert(min - 1, type), /must be between/, `${type} ${min - 1}`);
      await assert.rejects(insert(max + 1, type), /must be between/, `${type} ${max + 1}`);
    }
  });

  it("lets only a proven seller go higher on a full guide", async () => {
    await insert(PROVEN_SELLER.fullGuideMax, "full_guide", PROVEN);
    await assert.rejects(insert(PROVEN_SELLER.fullGuideMax + 1, "full_guide", PROVEN), /must be between/);
    await assert.rejects(insert(200, "single_round", PROVEN), /must be between/);
  });

  it("does not count refunds, repeat buyers or moved reviews towards proven", async () => {
    for (const [change, undo] of [
      [
        "insert into public.vault_refund_requests (purchase_id, status) values (7, 'refunded')",
        "delete from public.vault_refund_requests",
      ],
      ["insert into public.payments values ('pay_8', 'refunded')", "delete from public.payments"],
      [
        "update public.vault_purchases set buyer_id = 1 where id = 9",
        "update public.vault_purchases set buyer_id = 9 where id = 9",
      ],
      [
        "update public.vault_reviews set purchase_id = 6 where purchase_id = 5",
        "update public.vault_reviews set purchase_id = 5 where purchase_id = 6",
      ],
    ] as const) {
      await db.exec(change);
      await assert.rejects(insert(1200, "full_guide", PROVEN), /must be between/, change);
      await db.exec(undo);
    }
    await insert(1200, "full_guide", PROVEN);
  });

  it("lets a buyer edit a review but not move it, and the same for refunds", async () => {
    await asSeller("update public.vault_reviews set rating = rating, comment = 'ok'");
    await assert.rejects(asSeller("update public.vault_reviews set purchase_id = 6"), /permission denied/);
    await asSeller("update public.vault_refund_requests set contributor_response = 'x'");
    await assert.rejects(asSeller("update public.vault_refund_requests set purchase_id = 6"), /permission denied/);
  });

  it("fixes the type of a published guide and refuses a broken or huge body", async () => {
    await assert.rejects(
      asSeller("update public.vault_experiences set guide_type = 'single_round' where id = 2"),
      /cannot change/,
    );
    await assert.rejects(
      asSeller("update public.vault_experiences set rounds_data = '{}' where id = 2"),
      /too long/,
    );
    await assert.rejects(
      asSeller("update public.vault_experiences set tips_html = repeat('a', 500001) where id = 2"),
      /too long/,
    );
  });

  it("leaves an older out of band guide working until its price changes", async () => {
    await db.exec("update public.vault_experiences set view_count = 7 where id = 1");
    await asSeller("update public.vault_experiences set price_inr = 4999, status = 'published' where id = 1");
    await assert.rejects(asSeller("update public.vault_experiences set price_inr = 5000 where id = 1"), /between/);
    await asSeller("update public.vault_experiences set status = 'archived' where id = 1");
    await assert.rejects(db.exec("update public.vault_experiences set status = 'published' where id = 1"), /between/);
    await asSeller("update public.vault_experiences set price_inr = 999 where id = 1");
  });

  it("keeps the seller check away from users and limits the summary", async () => {
    await assert.rejects(asSeller(`select public.vault_seller_is_proven('${PROVEN}')`), /permission denied/);
    await assert.rejects(
      asSeller(`update public.vault_experiences set preview_summary = repeat('a', 601) where id = 1`),
      /preview_summary_check/,
    );
  });

  it("shows up as applied in verify-live-schema.sql, and is in the run-now bundle", async () => {
    const { rows } = await db.query<{ check_name: string; status: string }>(read("supabase/verify-live-schema.sql"));
    const studio = rows.filter((row) => row.check_name.startsWith("guide studio"));
    assert.equal(studio.length, 5);
    assert.deepEqual(studio.filter((row) => row.status !== "ok"), []);
    assert.ok(read("supabase/question-bank-run-now.sql").includes(read(MIGRATION)));
  });
});
