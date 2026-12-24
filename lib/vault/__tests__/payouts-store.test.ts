import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  loadPayoutDetails,
  loadPayoutQueue,
  loadSellerEarnings,
  recordPayout,
  savePayoutDetails,
} from "../payouts-store";

const NOW = new Date("2026-12-24T12:00:00Z");
const OLD = "2026-11-01T00:00:00Z";

type Row = Record<string, unknown>;

/** Enough of the Supabase query builder for these reads and writes. */
function fakeDb(tables: Record<string, Row[]>, missing: string[] = []) {
  const rpcCalls: Row[] = [];
  const writes: Array<{ table: string; row: Row }> = [];
  const from = (table: string) => {
    let rows = tables[table] ?? [];
    const error = missing.includes(table) ? { code: "42P01", message: `relation ${table} does not exist` } : null;
    const result = () => ({ data: error ? null : rows, error });
    const query = {
      select: () => query,
      order: () => query,
      eq: (column: string, value: unknown) => ((rows = rows.filter((row) => row[column] === value)), query),
      in: (column: string, values: unknown[]) => ((rows = rows.filter((row) => values.includes(row[column]))), query),
      range: (from_: number, to: number) => ((rows = rows.slice(from_, to + 1)), query),
      limit: (count: number) => ((rows = rows.slice(0, count)), query),
      maybeSingle: async () => ({ data: error ? null : (rows[0] ?? null), error }),
      upsert: async (row: Row) => (writes.push({ table, row }), { error }),
      insert: async (row: Row) => (writes.push({ table, row }), { error }),
      then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
    };
    return query;
  };
  const rpc = async (name: string, args: Row) => (rpcCalls.push({ name, ...args }), { data: "payout-1", error: null });
  return { db: { from, rpc } as unknown as SupabaseClient, rpcCalls, writes };
}

function tables(sales = 2): Record<string, Row[]> {
  const ids = Array.from({ length: sales }, (_, index) => `p${index + 1}`);
  return {
    vault_experiences: [{ id: "e1", seller_id: "s1", company: "Acme", role: "Analyst" }],
    vault_purchases: ids.map((id) => ({
      id,
      experience_id: "e1",
      buyer_id: `buyer_${id}`,
      amount_inr: 400,
      created_at: OLD,
      payment_status: "verified",
      payment_reference: `pay_${id}`,
    })),
    payments: ids.map((id) => ({
      id: `payment_${id}`,
      user_id: `buyer_${id}`,
      plan_id: "vault:e1",
      status: "paid",
      amount_paise: 47200,
      currency: "INR",
      updated_at: OLD,
    })),
    vault_refund_requests: [],
    vault_payout_sales: [],
    vault_payouts: [],
    vault_seller_payout_details: [
      {
        seller_id: "s1",
        legal_name: "Asha K",
        pan: "ABCPK1234F",
        method: "bank",
        upi_id: null,
        account_number: "123456789012",
        ifsc: "HDFC0001234",
      },
    ],
  };
}

const RECORD = { sellerId: "s1", purchaseIds: ["p1", "p2"], expectedTotalInr: 600, deductedInr: 0, paidOn: "2026-12-24", reference: "UTR123", actorId: "staff" };

describe("seller earnings", () => {
  it("lists each sale with its state and no buyer identity", async () => {
    const { db } = fakeDb(tables());
    const earnings = await loadSellerEarnings(db, "s1", NOW);
    assert.equal(earnings.sales.length, 2);
    assert.equal(earnings.totals.readyInr, 600);
    assert.equal(earnings.sales[0].guide, "Acme, Analyst");
    assert.doesNotMatch(JSON.stringify(earnings), /buyer|pay_p1/);
  });

  it("does not take another listing's payment as proof", async () => {
    const data = tables(1);
    data.payments[0].plan_id = "vault:other";
    const earnings = await loadSellerEarnings(fakeDb(data).db, "s1", NOW);
    assert.equal(earnings.sales[0].state, "on_hold");
  });

  it("counts a sale as kept while any payment for it stands", async () => {
    const data = tables(1);
    data.payments.push({ ...data.payments[0], id: "duplicate", status: "refunded" });
    data.payments.reverse();
    assert.equal((await loadSellerEarnings(fakeDb(data).db, "s1", NOW)).sales[0].state, "ready");
    data.payments = data.payments.filter((row) => row.status === "refunded");
    assert.equal((await loadSellerEarnings(fakeDb(data).db, "s1", NOW)).sales[0].state, "refunded");
  });

  it("still works before the payout SQL is run", async () => {
    const { db } = fakeDb(tables(), ["vault_payout_sales", "vault_payouts", "vault_seller_payout_details"]);
    const earnings = await loadSellerEarnings(db, "s1", NOW);
    assert.equal(earnings.ready, false);
    assert.equal(earnings.sales.length, 2);
    assert.deepEqual(await loadPayoutDetails(db, "s1"), { ready: false, details: null });
  });

  it("returns payout details masked", async () => {
    const { details } = await loadPayoutDetails(fakeDb(tables()).db, "s1");
    assert.equal(details?.panMasked, "••••••234F");
    assert.equal(details?.accountMasked, "••••9012");
    assert.doesNotMatch(JSON.stringify(details), /ABCPK1234F|123456789012/);
  });

  it("stores the accepted rules version with the details", async () => {
    const fake = fakeDb(tables());
    await savePayoutDetails(
      fake.db,
      "s1",
      { legalName: "Asha K", pan: "ABCPK1234F", method: "upi", upiId: "a@okbank", accountNumber: null, ifsc: null },
      NOW,
    );
    assert.equal(fake.writes[0].row.seller_id, "s1");
    assert.equal(fake.writes[0].row.account_number, null);
    assert.ok(fake.writes[0].row.rules_version);
    assert.equal(fake.writes[0].row.rules_accepted_at, NOW.toISOString());
  });
});

describe("recording a payout", () => {
  it("writes the audit row, then pays every ready sale", async () => {
    const fake = fakeDb(tables());
    const result = await recordPayout(fake.db, RECORD, NOW);
    assert.equal(result.ok, true);
    assert.equal(fake.writes[0].table, "admin_audit_log");
    assert.equal(fake.writes[0].row.action, "vault.payout.record");
    assert.doesNotMatch(JSON.stringify(fake.writes), /ABCPK|123456789012|UTR123/);
    assert.equal(fake.rpcCalls[0].name, "record_vault_payout");
    assert.equal((fake.rpcCalls[0].p_sales as Row[]).length, 2);
  });

  it("changes nothing without details, with a changed total, or without an audit log", async () => {
    const noDetails = { ...tables(), vault_seller_payout_details: [] };
    for (const [fake, input] of [
      [fakeDb(noDetails), RECORD],
      [fakeDb(tables()), { ...RECORD, expectedTotalInr: 900 }],
      [fakeDb(tables(), ["admin_audit_log"]), RECORD],
    ] as const) {
      const result = await recordPayout(fake.db, input, NOW);
      assert.equal(result.ok, false);
      assert.equal(fake.rpcCalls.length, 0);
    }
  });

  it("queues sellers who have money ready, with masked details", async () => {
    const queue = await loadPayoutQueue(fakeDb(tables()).db, NOW);
    assert.equal(queue.sellers.length, 1);
    assert.equal(queue.sellers[0].totals.readyInr, 600);
    assert.doesNotMatch(JSON.stringify(queue), /ABCPK1234F|123456789012/);
  });
});
