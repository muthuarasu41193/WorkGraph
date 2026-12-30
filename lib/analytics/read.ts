/**
 * Server-only reads for /admin/analytics. Service role. Every read is limited to a date window, selects
 * only the columns it needs and stops at a row cap (Supabase returns 1,000 rows a request, so reads page).
 * The `jobs` table is never touched. No resume, document or prompt content is read anywhere here.
 * A missing table gives { kind: "missing" } for that section only; the page shows the SQL notice.
 */
import { failureOf, run } from "@/lib/admin/store-supabase";
import type { Result } from "@/lib/admin/store";
import { getAiSpendSummary, type AiSpendSummary } from "@/lib/ai";

import { toRupeePaise } from "@/lib/billing/inr";

import { assumptionsFromRow, defaultsState, type AssumptionsState } from "./assumptions";
import type { AiRow, EventRow, PaymentRow, UsageRow } from "./compute";
import { countPasses } from "./daily";

export const PAGE_SIZE = 1000;
export const PAYMENT_WINDOW_DAYS = 365;
export const SIGNUP_WINDOW_DAYS = 90;
export const AI_WINDOW_DAYS = 90;
export const ACTIVITY_WINDOW_DAYS = 30;
export const ROW_CAPS = { payments: 5000, signups: 5000, events: 10000, usage: 10000, ai: 10000 } as const;
export const PEOPLE_LOOKUP_CAP = 200;
const ID_CHUNK = 100;
const UNDEFINED_COLUMN = "42703";

type Row = Record<string, unknown>;
type Admin = Parameters<Parameters<typeof run>[1]>[0];
// The query builder is built dynamically per table; its generic types do not help here.
type Query = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export type Capped<T> = { rows: T[]; capped: boolean };

const DAY_MS = 24 * 60 * 60 * 1000;
const sinceIso = (now: Date, days: number): string => new Date(now.getTime() - days * DAY_MS).toISOString();
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Reads newest rows first in pages of 1,000 until the cap. `capped` says rows older than the cap were left out. */
async function pagedRows(
  admin: Admin,
  table: string,
  columns: string,
  apply: (query: Query) => Query,
  cap: number,
): Promise<{ rows: Row[]; capped: boolean; error: { code?: string } | null }> {
  const rows: Row[] = [];
  for (let from = 0; from < cap; from += PAGE_SIZE) {
    const to = Math.min(from + PAGE_SIZE, cap) - 1;
    const { data, error } = await apply(admin.from(table).select(columns)).order("created_at", { ascending: false }).range(from, to);
    if (error) return { rows, capped: false, error };
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < to - from + 1) return { rows, capped: false, error: null };
  }
  return { rows, capped: true, error: null };
}

function section<T>(scope: string, table: string, columns: string, cap: number, apply: (q: Query) => Query, map: (row: Row) => T): Promise<Result<Capped<T>>> {
  return run(scope, async (admin) => {
    const result = await pagedRows(admin, table, columns, apply, cap);
    if (result.error) return failureOf(scope, result.error);
    return { kind: "ok", value: { rows: result.rows.map(map), capped: result.capped } };
  });
}

// ---------------------------------------------------------------- payments
export type PaymentsRead = Capped<PaymentRow> & { refundColumnsMissing: boolean };

const PAYMENT_BASE = "user_id, plan_id, amount_paise, currency, status, created_at";

const toPayment = (row: Row): PaymentRow => ({
  userId: str(row.user_id),
  planId: String(row.plan_id ?? ""),
  amountPaise: toRupeePaise(num(row.amount_paise), row.currency),
  status: String(row.status ?? ""),
  createdAt: String(row.created_at ?? ""),
  refundAmountPaise: toRupeePaise(num(row.refund_amount_paise), row.currency),
  refundedAt: str(row.refunded_at),
});

export function readPayments(now: Date): Promise<Result<PaymentsRead>> {
  return run("analytics-payments", async (admin) => {
    const apply = (q: Query) => q.in("status", ["paid", "refunded"]).gte("created_at", sinceIso(now, PAYMENT_WINDOW_DAYS));
    let missing = false;
    let result = await pagedRows(admin, "payments", `${PAYMENT_BASE}, refund_amount_paise, refunded_at`, apply, ROW_CAPS.payments);
    if (result.error?.code === UNDEFINED_COLUMN) {
      // Before the phase 5 SQL the refund columns do not exist: read without them.
      missing = true;
      result = await pagedRows(admin, "payments", PAYMENT_BASE, apply, ROW_CAPS.payments);
    }
    if (result.error) return failureOf("analytics-payments", result.error);
    return { kind: "ok", value: { rows: result.rows.map(toPayment), capped: result.capped, refundColumnsMissing: missing } };
  });
}

// ---------------------------------------------------------------- signups, activity
export type SignupsRead = { createdAts: string[]; capped: boolean; total: number | null };

export function readSignups(now: Date, days: number = SIGNUP_WINDOW_DAYS): Promise<Result<SignupsRead>> {
  return run("analytics-signups", async (admin) => {
    const [rowsResult, totalResult] = await Promise.all([
      pagedRows(admin, "profiles", "created_at", (q) => q.gte("created_at", sinceIso(now, days)), ROW_CAPS.signups),
      admin.from("profiles").select("*", { count: "exact", head: true }),
    ]);
    if (rowsResult.error) return failureOf("analytics-signups", rowsResult.error);
    const total = totalResult.error ? null : (totalResult.count ?? null);
    return { kind: "ok", value: { createdAts: rowsResult.rows.map((r) => String(r.created_at)), capped: rowsResult.capped, total } };
  });
}

export const readEvents = (now: Date, days: number = ACTIVITY_WINDOW_DAYS) =>
  section<EventRow>("analytics-events", "product_events", "user_id, event, created_at", ROW_CAPS.events, (q) => q.gte("created_at", sinceIso(now, days)), (r) => ({
    userId: str(r.user_id),
    event: String(r.event ?? ""),
    createdAt: String(r.created_at ?? ""),
  }));

export const readUsage = (now: Date, days: number = ACTIVITY_WINDOW_DAYS) =>
  section<UsageRow>("analytics-usage", "feature_usage", "user_id, feature, created_at", ROW_CAPS.usage, (q) => q.gte("created_at", sinceIso(now, days)), (r) => ({
    userId: str(r.user_id),
    feature: String(r.feature ?? ""),
    createdAt: String(r.created_at ?? ""),
  }));

export const readAi = (now: Date, days: number = AI_WINDOW_DAYS) =>
  section<AiRow>("analytics-ai", "ai_usage", "user_id, feature, estimated_cost_usd, cost_is_estimate, status, error_code, created_at", ROW_CAPS.ai, (q) => q.neq("model", "quota").gte("created_at", sinceIso(now, days)), (r) => ({
    userId: str(r.user_id),
    feature: String(r.feature ?? ""),
    costUsd: num(r.estimated_cost_usd),
    isEstimate: r.cost_is_estimate !== false,
    status: String(r.status ?? ""),
    errorCode: str(r.error_code),
    createdAt: String(r.created_at ?? ""),
  }));

// ---------------------------------------------------------------- passes
export type PassCounts = { paid: number; manual: number; complimentary: number | null; founders: number | null; expiring7: number };

async function headCount(admin: Admin, table: string, build: (q: Query) => Query): Promise<{ n: number | null; error: unknown }> {
  const { count, error } = await build(admin.from(table).select("*", { count: "exact", head: true }));
  return { n: error ? null : (count ?? 0), error };
}

/** Every profile with a running paid tier, a page at a time: one request returns at most 1,000 rows. */
async function activePaidTier(admin: Admin, nowIso: string): Promise<{ rows: Row[]; error: { code?: string } | null }> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("profiles")
      .select("id, subscription_expires_at")
      .in("subscription_tier", ["premium", "pro"])
      .or(`subscription_expires_at.is.null,subscription_expires_at.gt.${nowIso}`)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) return { rows, error };
    rows.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < PAGE_SIZE) return { rows, error: null };
  }
}

/**
 * "Paid" means an active Pass with a paid payment behind it. A tier set by hand is counted apart and
 * staff accounts are left out, so test accounts never look like customers.
 */
export function readPassCounts(now: Date): Promise<Result<PassCounts>> {
  return run("analytics-passes", async (admin) => {
    const nowIso = now.toISOString();
    const weekIso = new Date(now.getTime() + 7 * DAY_MS).toISOString();
    const [active, comp, staff] = await Promise.all([
      activePaidTier(admin, nowIso),
      headCount(admin, "access_grants", (q) => q.eq("kind", "allow").eq("scope_type", "plan").is("revoked_at", null).or(`expires_at.is.null,expires_at.gt.${nowIso}`)),
      admin.from("staff_roles").select("user_id, role"),
    ]);
    if (active.error) return failureOf("analytics-passes", active.error);
    const rows = active.rows;
    const ids = rows.map((r) => String(r.id));
    const buyers = new Set<string>();
    for (const part of chunks(ids, ID_CHUNK)) {
      const { data, error } = await admin.from("payments").select("user_id, plan_id").eq("status", "paid").in("user_id", part);
      if (error) return failureOf("analytics-passes", error);
      for (const row of (data ?? []) as Row[]) if (!/^(vault:|sprint)/.test(String(row.plan_id))) buyers.add(String(row.user_id));
    }
    // The access tables arrive with the SQL bundle: missing means "not counted yet", not a failure.
    const staffRows = staff.error ? [] : ((staff.data ?? []) as Row[]);
    const counts = countPasses(ids, buyers, new Set(staffRows.map((r) => String(r.user_id))));
    const expiring7 = rows.filter((r) => {
      const end = str(r.subscription_expires_at);
      return buyers.has(String(r.id)) && end !== null && new Date(end).getTime() <= new Date(weekIso).getTime();
    }).length;
    return {
      kind: "ok",
      value: { ...counts, expiring7, complimentary: comp.n, founders: staff.error ? null : staffRows.filter((r) => r.role === "founder").length },
    };
  });
}

// ---------------------------------------------------------------- people (staff only labels)
export type PersonInfo = {
  id: string;
  email: string | null;
  tier: string | null;
  expiresAt: string | null;
  complimentary: boolean;
  founder: boolean;
};

function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Email, plan and role for a capped list of user ids. Used for staff-facing labels and plan grouping only. */
export function readPeople(ids: readonly string[], now: Date): Promise<Result<PersonInfo[]>> {
  const unique = [...new Set(ids)].slice(0, PEOPLE_LOOKUP_CAP);
  if (unique.length === 0) return Promise.resolve({ kind: "ok", value: [] });
  return run("analytics-people", async (admin) => {
    const nowIso = now.toISOString();
    const people = new Map<string, PersonInfo>();
    const comp = new Set<string>();
    const founders = new Set<string>();
    for (const part of chunks(unique, ID_CHUNK)) {
      const [profiles, grants, roles] = await Promise.all([
        admin.from("profiles").select("id, email, subscription_tier, subscription_expires_at").in("id", part),
        admin.from("access_grants").select("user_id").in("user_id", part).eq("kind", "allow").eq("scope_type", "plan").is("revoked_at", null).or(`expires_at.is.null,expires_at.gt.${nowIso}`),
        admin.from("staff_roles").select("user_id").in("user_id", part).eq("role", "founder"),
      ]);
      if (profiles.error) return failureOf("analytics-people", profiles.error);
      for (const row of (profiles.data ?? []) as Row[]) {
        const id = str(row.id);
        if (id) people.set(id, { id, email: str(row.email), tier: str(row.subscription_tier), expiresAt: str(row.subscription_expires_at), complimentary: false, founder: false });
      }
      if (!grants.error) for (const row of (grants.data ?? []) as Row[]) { const id = str(row.user_id); if (id) comp.add(id); }
      if (!roles.error) for (const row of (roles.data ?? []) as Row[]) { const id = str(row.user_id); if (id) founders.add(id); }
    }
    const list = [...people.values()].map((p) => ({ ...p, complimentary: comp.has(p.id), founder: founders.has(p.id) }));
    return { kind: "ok", value: list };
  });
}

// ---------------------------------------------------------------- assumptions
export async function readAssumptionState(): Promise<AssumptionsState> {
  const result = await run<Row | null>("analytics-assumptions", async (admin) => {
    const { data, error } = await admin.from("business_cost_assumptions").select("payment_fee_percent, payment_fixed_fee_inr, usd_inr_rate").limit(1);
    if (error) return failureOf("analytics-assumptions", error);
    return { kind: "ok", value: ((data ?? []) as Row[])[0] ?? null };
  });
  if (result.kind === "missing") return defaultsState("missing");
  if (result.kind === "error") return defaultsState("error");
  const values = assumptionsFromRow(result.value);
  return values ? { source: "table", values } : defaultsState("empty");
}

export async function readAiBudget(): Promise<AiSpendSummary | null> {
  return getAiSpendSummary().catch(() => null);
}
