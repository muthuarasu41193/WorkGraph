/** Server-only reads that only the daily dashboard needs. Capped; no document or message body is read. */
import { failureOf, run } from "@/lib/admin/store-supabase";
import type { Result } from "@/lib/admin/store";
import { loadPayoutQueue } from "@/lib/vault/payouts-store";

type Row = Record<string, unknown>;
type Admin = Parameters<Parameters<typeof run>[1]>[0];
type Query = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE = 1000;
export const DAILY_ROW_CAP = 10_000;
const text = (v: unknown): string => (typeof v === "string" ? v : "");

async function allRows(admin: Admin, table: string, columns: string, order: string, tiebreak: string, apply: (q: Query) => Query) {
  const rows: Row[] = [];
  for (let from = 0; from < DAILY_ROW_CAP; from += PAGE) {
    const { data, error } = await apply(admin.from(table).select(columns)).order(order, { ascending: false }).order(tiebreak).range(from, from + PAGE - 1);
    if (error) return { rows, error };
    rows.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < PAGE) break;
  }
  return { rows, error: null };
}

export type VisitRow = { day: string; path: string; views: number; visits: number };

export function readVisits(now: Date, days = 31): Promise<Result<VisitRow[]>> {
  return run("dash-visits", async (admin) => {
    const since = new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 10);
    const result = await allRows(admin, "site_visits", "day, path, views, visits", "day", "path", (q) => q.gte("day", since));
    if (result.error) return failureOf("dash-visits", result.error);
    return { kind: "ok", value: result.rows.map((r) => ({ day: text(r.day), path: text(r.path), views: Number(r.views) || 0, visits: Number(r.visits) || 0 })) };
  });
}

export type VisitSourceRow = { day: string; source: string; visits: number };

export function readVisitSources(now: Date, days = 31): Promise<Result<VisitSourceRow[]>> {
  return run("dash-visit-sources", async (admin) => {
    const since = new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 10);
    const result = await allRows(admin, "site_visit_sources", "day, source, visits", "day", "source", (q) => q.gte("day", since));
    if (result.error) return failureOf("dash-visit-sources", result.error);
    return { kind: "ok", value: result.rows.map((r) => ({ day: text(r.day), source: text(r.source), visits: Number(r.visits) || 0 })) };
  });
}

export type CheckoutRow = { userId: string | null; createdAt: string; status: string };

/** Pass checkouts from the payments table: every order opened has a row, paid or not. */
export function readCheckouts(now: Date, days = 31): Promise<Result<CheckoutRow[]>> {
  return run("dash-checkouts", async (admin) => {
    const since = new Date(now.getTime() - days * DAY_MS).toISOString();
    const result = await allRows(admin, "payments", "user_id, plan_id, status, created_at", "created_at", "id", (q) => q.gte("created_at", since));
    if (result.error) return failureOf("dash-checkouts", result.error);
    const rows = result.rows.filter((r) => !/^(vault:|sprint)/.test(text(r.plan_id)));
    return { kind: "ok", value: rows.map((r) => ({ userId: text(r.user_id) || null, createdAt: text(r.created_at), status: text(r.status) })) };
  });
}

/** A queue count. null means it could not be read, which is not the same as empty. A table not set up has nothing waiting. */
export type Queues = {
  guideReports: number | null;
  refundRequests: number | null;
  submissions: number | null;
  takedowns: number | null;
  payoutsDue: number | null;
  failedPayments7: number | null;
  messages7: number | null;
  waitlist: number | null;
};

async function count(table: string, build: (q: Query) => Query): Promise<number | null> {
  const result = await run<number>(`dash-${table}`, async (admin) => {
    const { count: n, error } = await build(admin.from(table).select("*", { count: "exact", head: true }));
    return error ? failureOf(`dash-${table}`, error) : { kind: "ok", value: n ?? 0 };
  });
  if (result.kind === "missing") return 0;
  return result.kind === "ok" ? result.value : null;
}

async function payoutsDue(now: Date): Promise<number | null> {
  const result = await run<number>("dash-payouts", async (admin) => {
    const queue = await loadPayoutQueue(admin, now);
    if (!queue.ready) return { kind: "ok", value: 0 };
    return { kind: "ok", value: queue.sellers.filter((s) => s.totals.meetsMinimum).length };
  });
  return result.kind === "ok" ? result.value : null;
}

export async function readQueues(now: Date): Promise<Queues> {
  const week = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const [guideReports, refundRequests, submissions, takedowns, due, failedPayments7, messages7, waitlist] = await Promise.all([
    count("vault_guide_reports", (q) => q.in("status", ["open", "under_review"])),
    count("vault_refund_requests", (q) => q.in("status", ["open", "approved"])),
    count("question_submissions", (q) => q.eq("status", "pending")),
    count("takedown_requests", (q) => q.eq("status", "open")),
    payoutsDue(now),
    count("payments", (q) => q.eq("status", "failed").gte("created_at", week)),
    count("contact_messages", (q) => q.gte("created_at", week)),
    count("waitlist_signups", (q) => q),
  ]);
  return { guideReports, refundRequests, submissions, takedowns, payoutsDue: due, failedPayments7, messages7, waitlist };
}

export type Recent = {
  signups: Result<{ id: string; label: string; createdAt: string }[]>;
  payments: Result<{ id: string; userId: string | null; planId: string; amountMinor: number; currency: string; status: string; createdAt: string }[]>;
  messages: Result<{ id: string; name: string; subject: string; createdAt: string }[]>;
};

function latest<T>(table: string, columns: string, map: (r: Row) => T): Promise<Result<T[]>> {
  return run(`dash-latest-${table}`, async (admin) => {
    const { data, error } = await admin.from(table).select(columns).order("created_at", { ascending: false }).limit(8);
    if (error) return failureOf(`dash-latest-${table}`, error);
    return { kind: "ok", value: ((data ?? []) as unknown as Row[]).map(map) };
  });
}

export async function readRecent(): Promise<Recent> {
  const [signups, payments, messages] = await Promise.all([
    latest("profiles", "id, email, created_at", (r) => ({ id: text(r.id), label: text(r.email) || text(r.id).slice(0, 8), createdAt: text(r.created_at) })),
    latest("payments", "id, user_id, plan_id, amount_paise, currency, status, created_at", (r) => ({
      id: text(r.id), userId: text(r.user_id) || null, planId: text(r.plan_id), amountMinor: Number(r.amount_paise) || 0,
      currency: text(r.currency), status: text(r.status), createdAt: text(r.created_at),
    })),
    latest("contact_messages", "id, name, subject, created_at", (r) => ({ id: text(r.id), name: text(r.name), subject: text(r.subject), createdAt: text(r.created_at) })),
  ]);
  return { signups, payments, messages };
}
