import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { handleRecordPayout, handleRemovePayoutDetails, handleSavePayoutDetails } from "../payout-handlers";

const DETAILS = { legalName: "Asha K", pan: "ABCPK1234F", method: "upi", upiId: "asha@okbank", acceptRules: true };
const PAYOUT = {
  sellerId: "00000000-0000-0000-0000-000000000001",
  purchaseIds: ["00000000-0000-0000-0000-0000000000a1"],
  expectedTotalInr: 600,
  deductedInr: 0,
  paidOn: "2026-12-20",
  reference: "UTR123456",
};
const NOW = new Date("2026-12-24T12:00:00Z");

function spyDb() {
  const calls: Array<{ table: string; op: string; value: unknown }> = [];
  const db = {
    from: (table: string) => ({
      upsert: async (value: Record<string, unknown>) => (calls.push({ table, op: "upsert", value }), { error: null }),
      delete: () => ({
        eq: async (_column: string, value: unknown) => (calls.push({ table, op: "delete", value }), { error: null }),
      }),
    }),
  } as unknown as SupabaseClient;
  return { db, calls };
}

const allow = () => ({ allowed: true, retryAfterSec: 0 });

describe("saving payout details", () => {
  it("collects nothing while payouts are off", async () => {
    const { db, calls } = spyDb();
    const result = await handleSavePayoutDetails({ open: false, userId: "s1", body: DETAILS, db, rateLimit: allow });
    assert.equal(result.status, 404);
    assert.equal(calls.length, 0);
  });

  it("needs a signed-in seller and saves under their id only", async () => {
    const { db, calls } = spyDb();
    const anonymous = await handleSavePayoutDetails({ open: true, userId: null, body: DETAILS, db, rateLimit: allow });
    assert.equal(anonymous.status, 401);
    const result = await handleSavePayoutDetails({
      open: true,
      userId: "s1",
      body: { ...DETAILS, seller_id: "someone-else", sellerId: "someone-else" },
      db,
      rateLimit: allow,
    });
    assert.equal(result.status, 200);
    assert.equal((calls[0].value as { seller_id: string }).seller_id, "s1");
    assert.doesNotMatch(JSON.stringify(result.body), /ABCPK1234F/);
  });

  it("returns field errors, and stops when rate limited", async () => {
    const { db, calls } = spyDb();
    const bad = await handleSavePayoutDetails({ open: true, userId: "s1", body: { pan: "x" }, db, rateLimit: allow });
    assert.equal(bad.status, 400);
    const limited = await handleSavePayoutDetails({
      open: true,
      userId: "s1",
      body: DETAILS,
      db,
      rateLimit: () => ({ allowed: false, retryAfterSec: 60 }),
    });
    assert.equal(limited.status, 429);
    assert.equal(calls.length, 0);
  });

  it("lets a seller remove their details even after payouts are switched off", async () => {
    const { db, calls } = spyDb();
    assert.equal((await handleRemovePayoutDetails({ userId: "s1", db })).status, 200);
    assert.deepEqual(calls, [{ table: "vault_seller_payout_details", op: "delete", value: "s1" }]);
    assert.equal((await handleRemovePayoutDetails({ userId: null, db })).status, 401);
  });
});

describe("recording a payout by hand", () => {
  const run = (patch: Record<string, unknown>, open = true) =>
    handleRecordPayout({ open, actorId: "staff", body: { ...PAYOUT, ...patch }, db: spyDb().db, now: NOW });

  it("is off with the switch", async () => {
    assert.equal((await run({}, false)).status, 404);
  });

  it("refuses a future date, a missing reference or a bad amount", async () => {
    for (const patch of [
      { paidOn: "2026-12-30" },
      { paidOn: "soon" },
      { paidOn: "2026-02-31" },
      { reference: " " },
      { expectedTotalInr: "600" },
      { deductedInr: -1 },
      { sellerId: "s1" },
      { purchaseIds: [] },
    ]) {
      assert.equal((await run(patch)).status, 400, JSON.stringify(patch));
    }
  });
});

describe("payout surfaces", () => {
  const read = (path: string) => readFileSync(join(import.meta.dirname, "../../..", path), "utf8");

  it("guards the admin route and page before reading anything", () => {
    const route = read("app/api/admin/vault/payouts/route.ts");
    assert.ok(route.indexOf('requireStaffApi("admin")') > 0);
    assert.ok(route.indexOf('requireStaffApi("admin")') < route.indexOf("request.json"));
    assert.match(read("app/admin/vault-payouts/page.tsx"), /requireStaffPage\("admin"\)/);
  });

  it("never logs the request or the details", () => {
    for (const file of [
      "lib/vault/payout-handlers.ts",
      "lib/vault/payouts-store.ts",
      "app/api/vault/payout-details/route.ts",
      "app/api/admin/vault/payouts/route.ts",
    ]) {
      // Only the caught error may go to the logger, which keeps just its name.
      assert.doesNotMatch(read(file), /console\.|logRouteError\("[^"]*",\s*(?!\s|error\))/, file);
    }
  });
});
