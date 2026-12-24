/**
 * Payout reads and writes. Server only: every call takes the service-role
 * client, and callers scope it to the session user or check staff first.
 * PAN and account numbers leave this file masked. Nothing here is logged.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  maskAccountNumber,
  maskPan,
  PAYOUT_RULES_VERSION,
  payoutTotals,
  planPayout,
  toSale,
  type MaskedPayoutDetails,
  type PayoutDetails,
  type PayoutTotals,
  type Sale,
  type SaleInput,
  type SalePayment,
} from "./payouts";

type Row = Record<string, unknown>;
type QueryError = { code?: string; message?: string } | null;
type Page = PromiseLike<{ data: unknown; error: QueryError }>;

const PAGE_SIZE = 1000;
const CHUNK = 100;
const HISTORY_LIMIT = 50;
const DETAILS_TABLE = "vault_seller_payout_details";

const text = (value: unknown) => (typeof value === "string" ? value : "");

function isMissingTable(error: QueryError): boolean {
  return Boolean(error) && (error?.code === "42P01" || error?.code === "PGRST205");
}

/** Every row, past the API's page limit. `null` when the table is not there yet. */
async function readAll(page: (from: number, to: number) => Page): Promise<Row[] | null> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (isMissingTable(error)) return null;
    if (error) throw new Error("vault_payout_read_failed");
    const batch = (data ?? []) as Row[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

async function readIn(
  db: SupabaseClient,
  table: string,
  columns: string,
  column: string,
  values: string[],
  orderBy: string,
): Promise<Row[] | null> {
  const rows: Row[] = [];
  for (let start = 0; start < values.length; start += CHUNK) {
    const some = values.slice(start, start + CHUNK);
    // A fixed order, so paging cannot repeat or skip a row.
    const batch = await readAll((from, to) =>
      db.from(table).select(columns).in(column, some).order(orderBy).range(from, to),
    );
    if (!batch) return null;
    rows.push(...batch);
  }
  return rows;
}

const paymentKey = (buyerId: unknown, planId: unknown) => `${text(buyerId)} ${text(planId)}`;

/**
 * The payment behind a purchase: by buyer and listing, never by the reference
 * on the purchase, which moves if the buyer pays twice. A payment that stands
 * wins over a refunded one.
 */
function paymentFor(purchase: Row, payments: Map<string, Row[]>): SalePayment | null {
  const rows = payments.get(paymentKey(purchase.buyer_id, `vault:${text(purchase.experience_id)}`)) ?? [];
  const found = rows
    .filter((row) => row.status === "paid" || row.status === "refunded")
    .map((row) => ({
      status: text(row.status),
      amountPaise: Number(row.amount_paise),
      currency: text(row.currency),
      refundedPaise: Number(row.refund_amount_paise ?? 0),
      paidAt: text(row.updated_at) || text(row.created_at) || null,
      orderedAt: text(row.created_at) || null,
    }));
  return found.find((payment) => payment.status === "paid" && payment.refundedPaise === 0) ?? found[0] ?? null;
}

function groupPayments(rows: Row[]): Map<string, Row[]> {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = paymentKey(row.user_id, row.plan_id);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return groups;
}

const byKey = (rows: Row[], key: string) => new Map(rows.map((row) => [text(row[key]), row]));

/** Turns verified purchases into sales. `ready` is false until the payout SQL is run. */
async function buildSales(
  db: SupabaseClient,
  guides: Row[],
  purchases: Row[],
  now: Date,
): Promise<{ ready: boolean; sales: Array<Sale & { sellerId: string }> }> {
  const ids = purchases.map((row) => text(row.id));
  const planIds = [...new Set(purchases.map((row) => `vault:${text(row.experience_id)}`))];
  const [payments, refunds, paid] = await Promise.all([
    // All columns, so this works on a database without the newer refund columns.
    readIn(db, "payments", "*", "plan_id", planIds, "id"),
    readIn(db, "vault_refund_requests", "purchase_id, status", "purchase_id", ids, "purchase_id"),
    readIn(db, "vault_payout_sales", "*", "purchase_id", ids, "purchase_id"),
  ]);
  const payouts = paid
    ? await readIn(db, "vault_payouts", "id, paid_on", "id", [...new Set(paid.map((row) => text(row.payout_id)))], "id")
    : null;

  const guideById = byKey(guides, "id");
  const paymentsByBuyer = groupPayments(payments ?? []);
  const refundByPurchase = byKey(refunds ?? [], "purchase_id");
  const paidByPurchase = byKey(paid ?? [], "purchase_id");
  const payoutById = byKey(payouts ?? [], "id");

  const sales = purchases.map((purchase) => {
    const id = text(purchase.id);
    const guide = guideById.get(text(purchase.experience_id));
    const item = paidByPurchase.get(id);
    const input: SaleInput = {
      purchaseId: id,
      experienceId: text(purchase.experience_id),
      guide: [text(guide?.company), text(guide?.role)].filter(Boolean).join(", ") || "Untitled guide",
      purchasedAt: text(purchase.created_at),
      amountInr: Number(purchase.amount_inr),
      payment: paymentFor(purchase, paymentsByBuyer),
      refundRequest: text(refundByPurchase.get(id)?.status) || null,
      payout: item
        ? {
            paidOn: text(payoutById.get(text(item.payout_id))?.paid_on),
            priceInr: Number(item.price_inr),
            feeInr: Number(item.fee_inr),
            keepInr: Number(item.keep_inr),
            recovered: Boolean(item.recovered_payout_id),
          }
        : null,
    };
    return { ...toSale(input, { now }), sellerId: text(guide?.seller_id) };
  });

  sales.sort((a, b) => b.soldAt.localeCompare(a.soldAt));
  return { ready: paid !== null, sales: sales.filter((sale) => sale.priceInr > 0) };
}

const PURCHASE_COLUMNS = "id, experience_id, buyer_id, amount_inr, created_at";
const GUIDE_COLUMNS = "id, seller_id, company, role";

export type PayoutRecord = { id: string; paidOn: string; amountInr: number; deductedInr: number; reference: string };

export type SellerEarnings = { ready: boolean; sales: Sale[]; totals: PayoutTotals; payouts: PayoutRecord[] };

const toPayoutRecord = (row: Row): PayoutRecord => ({
  id: text(row.id),
  paidOn: text(row.paid_on),
  amountInr: Number(row.amount_inr),
  deductedInr: Number(row.deducted_inr),
  reference: text(row.reference),
});

async function sellerSales(db: SupabaseClient, sellerId: string, now: Date) {
  // Every guide, so archiving one does not hide money owed on it.
  const guides =
    (await readAll((from, to) =>
      db.from("vault_experiences").select(GUIDE_COLUMNS).eq("seller_id", sellerId).order("id").range(from, to),
    )) ?? [];
  const purchases: Row[] = [];
  const guideIds = guides.map((row) => text(row.id));
  for (let start = 0; start < guideIds.length; start += CHUNK) {
    const some = guideIds.slice(start, start + CHUNK);
    const batch = await readAll((from, to) =>
      db
        .from("vault_purchases")
        .select(PURCHASE_COLUMNS)
        .eq("payment_status", "verified")
        .in("experience_id", some)
        .order("id")
        .range(from, to),
    );
    purchases.push(...(batch ?? []));
  }
  return buildSales(db, guides, purchases, now);
}

/** One seller's sales. No buyer identity is read. */
export async function loadSellerEarnings(
  db: SupabaseClient,
  sellerId: string,
  now: Date = new Date(),
): Promise<SellerEarnings> {
  const { ready, sales } = await sellerSales(db, sellerId, now);
  const history = await readAll((from, to) =>
    db.from("vault_payouts").select("*").eq("seller_id", sellerId).order("paid_on", { ascending: false }).range(from, to),
  );
  const shown: Sale[] = sales.map((sale) => ({ ...sale, sellerId: undefined }));
  return { ready, sales: shown, totals: payoutTotals(shown), payouts: (history ?? []).map(toPayoutRecord) };
}

function maskDetails(row: Row): MaskedPayoutDetails {
  const account = text(row.account_number);
  return {
    legalName: text(row.legal_name),
    panMasked: maskPan(text(row.pan)),
    method: row.method === "bank" ? "bank" : "upi",
    upiId: text(row.upi_id) || null,
    accountMasked: account ? maskAccountNumber(account) : null,
    ifsc: text(row.ifsc) || null,
  };
}

export async function loadPayoutDetails(
  db: SupabaseClient,
  sellerId: string,
): Promise<{ ready: boolean; details: MaskedPayoutDetails | null }> {
  const { data, error } = await db.from(DETAILS_TABLE).select("*").eq("seller_id", sellerId).maybeSingle();
  if (isMissingTable(error)) return { ready: false, details: null };
  if (error) throw new Error("vault_payout_read_failed");
  return { ready: true, details: data ? maskDetails(data as Row) : null };
}

/** `value` must come from `parsePayoutDetails`, and `sellerId` from the session. */
export async function savePayoutDetails(
  db: SupabaseClient,
  sellerId: string,
  value: PayoutDetails,
  now: Date = new Date(),
): Promise<void> {
  const { error } = await db.from(DETAILS_TABLE).upsert(
    {
      seller_id: sellerId,
      legal_name: value.legalName,
      pan: value.pan,
      method: value.method,
      upi_id: value.upiId,
      account_number: value.accountNumber,
      ifsc: value.ifsc,
      rules_version: PAYOUT_RULES_VERSION,
      rules_accepted_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
    { onConflict: "seller_id" },
  );
  if (error) throw new Error("vault_payout_write_failed");
}

export async function deletePayoutDetails(db: SupabaseClient, sellerId: string): Promise<void> {
  const { error } = await db.from(DETAILS_TABLE).delete().eq("seller_id", sellerId);
  if (error && !isMissingTable(error)) throw new Error("vault_payout_write_failed");
}

export type QueuedSeller = {
  sellerId: string;
  details: MaskedPayoutDetails | null;
  sales: Sale[];
  totals: PayoutTotals;
};

export type PayoutQueue = {
  ready: boolean;
  sellers: QueuedSeller[];
  history: Array<PayoutRecord & { sellerId: string }>;
};

/** For the admin page: sellers with money ready, or with a paid sale since refunded. */
export async function loadPayoutQueue(db: SupabaseClient, now: Date = new Date()): Promise<PayoutQueue> {
  const purchases =
    (await readAll((from, to) =>
      db.from("vault_purchases").select(PURCHASE_COLUMNS).eq("payment_status", "verified").order("id").range(from, to),
    )) ?? [];
  const guideIds = [...new Set(purchases.map((row) => text(row.experience_id)))];
  const guides = (await readIn(db, "vault_experiences", GUIDE_COLUMNS, "id", guideIds, "id")) ?? [];
  const { ready, sales } = await buildSales(db, guides, purchases, now);

  const bySeller = new Map<string, Sale[]>();
  for (const { sellerId, ...sale } of sales) {
    bySeller.set(sellerId, [...(bySeller.get(sellerId) ?? []), sale]);
  }
  const owed = [...bySeller.entries()].filter(([, rows]) =>
    rows.some((row) => row.state === "ready" || row.owedBackInr > 0),
  );
  const detailRows = await readIn(db, DETAILS_TABLE, "*", "seller_id", owed.map(([sellerId]) => sellerId), "seller_id");
  const details = byKey(detailRows ?? [], "seller_id");
  const history = await db.from("vault_payouts").select("*").order("paid_on", { ascending: false }).limit(HISTORY_LIMIT);

  return {
    ready,
    sellers: owed
      .map(([sellerId, rows]) => {
        const row = details.get(sellerId);
        return { sellerId, details: row ? maskDetails(row) : null, sales: rows, totals: payoutTotals(rows) };
      })
      .sort((a, b) => b.totals.readyInr - a.totals.readyInr),
    history: ((history.data ?? []) as Row[]).map((row) => ({ ...toPayoutRecord(row), sellerId: text(row.seller_id) })),
  };
}

export type RecordPayoutInput = {
  sellerId: string;
  /** The sales the person paying was shown. */
  purchaseIds: string[];
  expectedTotalInr: number;
  deductedInr: number;
  paidOn: string;
  reference: string;
  /** The staff member recording it. */
  actorId: string;
};

export type RecordPayoutResult = { ok: true; amountInr: number } | { ok: false; status: number; error: string };

const refuse = (status: number, error: string): RecordPayoutResult => ({ ok: false, status, error });

/**
 * Records a payment that was already made by hand. The server works out which
 * sales it covers. The database refuses a sale that was paid before.
 */
export async function recordPayout(
  db: SupabaseClient,
  input: RecordPayoutInput,
  now: Date = new Date(),
): Promise<RecordPayoutResult> {
  const details = await loadPayoutDetails(db, input.sellerId);
  if (!details.ready) return refuse(503, "Run the payout SQL before recording payouts.");
  if (!details.details) return refuse(409, "This seller has not given payout details.");

  const { sales } = await sellerSales(db, input.sellerId, now);
  const plan = planPayout(sales, input);
  if (!plan.ok) return refuse(409, plan.error);

  const log = (action: string, details: Row) =>
    db.from("admin_audit_log").insert({ actor_id: input.actorId, action, target_user_id: input.sellerId, details });
  const audit = await log("vault.payout.record", {
    amount_inr: plan.sentInr,
    deducted_inr: plan.deductedInr,
    sales: plan.items.length,
  });
  if (audit.error) return refuse(500, "Could not write the audit log, so nothing was recorded.");

  const { error } = await db.rpc("record_vault_payout", {
    p_seller: input.sellerId,
    p_paid_on: input.paidOn,
    p_reference: input.reference,
    p_deducted: plan.deductedInr,
    p_recorded_by: input.actorId,
    p_sales: plan.items,
    p_recovered: plan.recovered,
  });
  if (error) {
    await log("vault.payout.record.failed", {});
    return error.code === "23505"
      ? refuse(409, "One of these sales is already paid. Reload the page.")
      : refuse(500, "The payout could not be recorded.");
  }
  return { ok: true, amountInr: plan.sentInr };
}
