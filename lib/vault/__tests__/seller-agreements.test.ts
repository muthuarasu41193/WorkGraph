import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";

import { VAULT_ATTESTATION_COPY } from "../attestation";
import { agreementText, buildSellerAgreementEmail, recordSellerAgreement } from "../seller-agreements";
import { SELLER_TERMS, SELLER_TERMS_VERSION } from "../seller-terms";

const root = join(import.meta.dirname, "../../..");
const input = { sellerId: "s1", sellerEmail: "a@example.test", guideId: "g1", acceptedAt: "2026-12-21T00:00:00Z" };

function fakeAdmin(error: { code: string } | null, rows: Record<string, unknown>[] = []): SupabaseClient {
  return {
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        rows.push(row);
        return { error };
      },
    }),
  } as unknown as SupabaseClient;
}

describe("seller agreement record", () => {
  it("stores the whole text the seller accepted, with its fingerprint", async () => {
    const rows: Record<string, unknown>[] = [];
    assert.equal(await recordSellerAgreement(fakeAdmin(null, rows), input), "recorded");
    assert.equal(rows[0].terms_text, agreementText());
    assert.equal(rows[0].terms_version, SELLER_TERMS_VERSION);
    assert.match(String(rows[0].terms_sha256), /^[0-9a-f]{64}$/);
    for (const section of SELLER_TERMS) assert.ok(agreementText().includes(section.title));
    for (const line of VAULT_ATTESTATION_COPY) assert.ok(agreementText().includes(line));
  });

  it("lets publishing carry on only when the table is not there yet", async () => {
    assert.equal(await recordSellerAgreement(fakeAdmin({ code: "PGRST205" }), input), "table-missing");
    await assert.rejects(recordSellerAgreement(fakeAdmin({ code: "57014" }), input), /not recorded/);
  });

  it("emails the seller the same text", () => {
    const mail = buildSellerAgreementEmail({ to: input.sellerEmail, guideId: "g1", acceptedAt: input.acceptedAt });
    assert.equal(mail.to, input.sellerEmail);
    assert.ok(mail.text?.includes(agreementText()));
  });

  it("is saved before the guide is published", () => {
    const server = readFileSync(join(root, "lib/vault-server.ts"), "utf8");
    const saved = server.indexOf("await recordSellerAgreement(");
    assert.ok(saved > 0 && saved < server.indexOf(".update(patch)"));
  });
});

describe("vault_seller_agreements rights", () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql as 'select null::uuid';
    `);
    const sql = readFileSync(join(root, "supabase/migrations/20261231130000_vault_seller_agreements.sql"), "utf8");
    await db.exec(sql);
    await db.exec(sql);
  });

  after(() => db.close());

  it("lets no visitor or seller write or erase a record", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [
        "insert into public.vault_seller_agreements (guide_id) values (gen_random_uuid())",
        "update public.vault_seller_agreements set terms_text = 'x'",
        "delete from public.vault_seller_agreements",
      ]) {
        await db.exec(`set role ${role}`);
        await assert.rejects(db.query(sql), /permission denied/, `${role}: ${sql}`);
        await db.exec("reset role");
      }
    }
  });
});
