import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { handleSaveSellerProfile } from "../seller-profile-handlers";
import { loadSellerProfile, publicSeller } from "../seller-profile-store";

const SELLER = "00000000-0000-4000-8000-000000000001";
const PAGE = "00000000-0000-4000-8000-0000000000f1";

type Fake = { row?: Record<string, unknown> | null; code?: string };

function fakeDb(fake: Fake = {}) {
  const writes: unknown[] = [];
  const error = fake.code ? { code: fake.code } : null;
  const db = {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: error ? null : (fake.row ?? null), error }) }),
      }),
      upsert: (value: unknown) => {
        writes.push(["upsert", value]);
        return { select: () => ({ single: async () => ({ data: error ? null : { public_id: PAGE }, error }) }) };
      },
      delete: () => ({
        eq: (column: string, value: string) => ({
          is: async () => {
            writes.push(["delete", column, value]);
            return { error };
          },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
  return { db, writes };
}

const save = (body: unknown, db: SupabaseClient | null, userId: string | null = SELLER, allowed = true) =>
  handleSaveSellerProfile({ userId, body, db, rateLimit: () => ({ allowed }) });

describe("seller page settings", () => {
  it("saves the tidied name for the signed-in seller only", async () => {
    const { db, writes } = fakeDb();
    const result = await save({ displayName: "  Ravi  K ", showPage: true, seller_id: "other" }, db);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true, displayName: "Ravi K", showPage: true, publicId: PAGE });
    const [kind, value] = writes[0] as [string, Record<string, unknown>];
    assert.equal(kind, "upsert");
    assert.equal(value.seller_id, SELLER);
    assert.equal(value.display_name, "Ravi K");
    assert.equal(value.show_page, true);
  });

  it("refuses signed-out, rate-limited, contact-detail and nameless requests", async () => {
    const { db, writes } = fakeDb();
    assert.equal((await save({ displayName: "Ravi", showPage: true }, db, null)).status, 401);
    assert.equal((await save({ displayName: "Ravi", showPage: true }, db, SELLER, false)).status, 429);
    assert.equal((await save({ displayName: "t.me", showPage: true }, db)).status, 400);
    assert.equal((await save({ displayName: "  ", showPage: true }, db)).status, 400);
    assert.equal((await save({ displayName: "Ravi" }, db)).status, 400);
    assert.equal(writes.length, 0);
  });

  it("removes the row when the name is cleared and the page is off", async () => {
    const { db, writes } = fakeDb();
    assert.equal((await save({ displayName: "", showPage: false }, db)).status, 200);
    assert.deepEqual(writes, [["delete", "seller_id", SELLER]]);
  });

  it("says it is unavailable when the database is not ready", async () => {
    assert.equal((await save({ displayName: "Ravi", showPage: true }, null)).status, 503);
    const { db } = fakeDb({ code: "PGRST205" });
    assert.equal((await save({ displayName: "Ravi", showPage: true }, db)).status, 503);
  });
});

describe("public seller page", () => {
  const row = (display_name: string, show_page: boolean, hidden_at: string | null = null) =>
    fakeDb({ row: { seller_id: SELLER, public_id: PAGE, display_name, show_page, hidden_at } }).db;

  it("exists only after the seller opts in", async () => {
    assert.deepEqual(await publicSeller(row("Ravi", true), PAGE), { sellerId: SELLER, name: "Ravi" });
    assert.equal(await publicSeller(row("Ravi", false), PAGE), null);
    assert.equal(await publicSeller(fakeDb().db, PAGE), null);
  });

  it("is withheld for a bad id, a hidden page, an unsafe name or a missing table", async () => {
    assert.equal(await publicSeller(row("Ravi", true), "not-a-uuid"), null);
    assert.equal(await publicSeller(row("Ravi", true, "2026-12-24T00:00:00Z"), PAGE), null);
    assert.equal(await publicSeller(row("call 9876543210", true), PAGE), null);
    assert.equal(await publicSeller(fakeDb({ code: "42P01" }).db, PAGE), null);
    assert.deepEqual(await loadSellerProfile(fakeDb({ code: "42P01" }).db, SELLER), {
      ready: false,
      profile: null,
    });
    await assert.rejects(loadSellerProfile(fakeDb({ code: "XX000" }).db, SELLER));
  });
});

describe("seller page listing", () => {
  const root = join(import.meta.dirname, "../../..");
  const read = (path: string) => readFileSync(join(root, path), "utf8");

  it("lists only published guides that were not removed", () => {
    const body = read("lib/vault-server.ts").match(/export async function listPublishedExperiences[\s\S]*?\n}/);
    assert.ok(body);
    assert.match(body[0], /\.eq\("status", "published"\)/);
    assert.match(body[0], /\.is\("removed_at", null\)/);
    assert.match(body[0], /\.eq\("seller_id", sellerId\)/);
  });

  it("checks the opt-in before listing, and reads nothing from the profile", () => {
    const page = read("app/interview-vault/sellers/[id]/page.tsx");
    assert.match(page, /publicSeller\(/);
    // The account id must not travel to the browser with the listed guides.
    assert.match(page, /seller_id: ""/);
    assert.match(page, /guides\.length === 0/);
    assert.match(page, /notFound\(\)/);
    assert.doesNotMatch(page, /profiles|\.email|legal_name|company_email/);
  });
});
