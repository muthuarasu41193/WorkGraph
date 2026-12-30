/**
 * Server-only reads for /admin/payments and /admin/subscriptions. Read-only, capped, metadata only.
 * Payment rows come from the payments table and nothing else: no row is ever made up.
 */
import { z } from "zod";

import { dateBounds, validDay } from "./period";
import { failureOf, run } from "./store-supabase";
import type { Result } from "./store";

export const PAYMENT_STATUSES = ["created", "paid", "failed", "refunded"] as const;
export const PAYMENTS_PAGE_SIZE = 25;
export const SUBSCRIPTION_SECTION_CAP = 50;

const paymentQuerySchema = z.object({
  status: z.enum(PAYMENT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  from: z.string().optional(),
  to: z.string().optional(),
});

export type PaymentListQuery = z.infer<typeof paymentQuerySchema>;

/** Lenient: a bad value falls back to the default instead of erroring. */
export function parsePaymentQuery(params: Record<string, string | string[] | undefined>): PaymentListQuery {
  const pick = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const status = paymentQuerySchema.shape.status.safeParse(pick("status"));
  const page = paymentQuerySchema.shape.page.safeParse(pick("page"));
  const [from, to] = [validDay(pick("from")), validDay(pick("to"))];
  return { status: status.success ? status.data : undefined, page: page.success ? page.data : 1, ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

export type PaymentItem = {
  id: string;
  userId: string | null;
  userLabel: string | null;
  planId: string;
  amountPaise: number;
  currency: string;
  status: string;
  createdAt: string;
  refundAmountPaise: number | null;
  refundedAt: string | null;
};

export type PaymentPage = { items: PaymentItem[]; total: number; pageSize: number; refundColumnsMissing: boolean };

type Row = Record<string, unknown>;
type Admin = Parameters<Parameters<typeof run>[1]>[0];

const BASE = "id, user_id, plan_id, amount_paise, currency, status, created_at";
const WITH_REFUNDS = `${BASE}, refund_amount_paise, refunded_at`;
const UNDEFINED_COLUMN = "42703";
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

async function emailsFor(admin: Admin, ids: string[]): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  if (ids.length === 0) return labels;
  const { data } = await admin.from("profiles").select("id, email").in("id", ids);
  for (const row of (data ?? []) as Row[]) if (typeof row.id === "string" && typeof row.email === "string") labels.set(row.id, row.email);
  return labels;
}

function pageRows(admin: Admin, columns: string, query: PaymentListQuery) {
  let builder = admin.from("payments").select(columns, { count: "exact" }).order("created_at", { ascending: false });
  if (query.status) builder = builder.eq("status", query.status);
  const { gte, lt } = dateBounds(query);
  if (gte) builder = builder.gte("created_at", gte);
  if (lt) builder = builder.lt("created_at", lt);
  const from = (query.page - 1) * PAYMENTS_PAGE_SIZE;
  return builder.range(from, from + PAYMENTS_PAGE_SIZE - 1);
}

export function listPayments(query: PaymentListQuery): Promise<Result<PaymentPage>> {
  return run("payments-list", async (admin) => {
    let refundColumnsMissing = false;
    let result = await pageRows(admin, WITH_REFUNDS, query);
    if (result.error && (result.error as { code?: string }).code === UNDEFINED_COLUMN) {
      // Before the phase 5 SQL the refund columns do not exist: list without them.
      refundColumnsMissing = true;
      result = await pageRows(admin, BASE, query);
    }
    if (result.error) return failureOf("payments-list", result.error);
    const list = (result.data ?? []) as unknown as Row[];
    const labels = await emailsFor(admin, [...new Set(list.flatMap((r) => (typeof r.user_id === "string" ? [r.user_id] : [])))]);
    const items = list.map((r): PaymentItem => ({
      id: String(r.id),
      userId: str(r.user_id),
      userLabel: typeof r.user_id === "string" ? (labels.get(r.user_id) ?? null) : null,
      planId: String(r.plan_id),
      amountPaise: typeof r.amount_paise === "number" ? r.amount_paise : 0,
      currency: String(r.currency),
      status: String(r.status),
      createdAt: String(r.created_at),
      refundAmountPaise: typeof r.refund_amount_paise === "number" ? r.refund_amount_paise : null,
      refundedAt: str(r.refunded_at),
    }));
    return { kind: "ok", value: { items, total: result.count ?? items.length, pageSize: PAYMENTS_PAGE_SIZE, refundColumnsMissing } };
  });
}

export type PaidPassItem = { userId: string; label: string; tier: string; expiresAt: string | null; hasPaidPayment: boolean };
export type GrantItem = { grantId: string; userId: string; label: string; scopeKey: string; expiresAt: string | null; reason: string | null; createdAt: string };
export type FounderItem = { userId: string; label: string };
export type SectionPage<T> = { items: T[]; total: number };

export type SubscriptionOverview = {
  paidPasses: Result<SectionPage<PaidPassItem>>;
  complimentary: Result<SectionPage<GrantItem>>;
  founders: Result<SectionPage<FounderItem>>;
  featureGrants: Result<SectionPage<GrantItem>>;
};

async function activeGrants(scope: "plan" | "feature", now: Date): Promise<Result<SectionPage<GrantItem>>> {
  return run(`subscriptions-${scope}-grants`, async (admin) => {
    const { data, count, error } = await admin
      .from("access_grants")
      .select("id, user_id, scope_key, expires_at, reason, created_at", { count: "exact" })
      .eq("kind", "allow")
      .eq("scope_type", scope)
      .is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`)
      .order("created_at", { ascending: false })
      .limit(SUBSCRIPTION_SECTION_CAP);
    if (error) return failureOf(`subscriptions-${scope}-grants`, error);
    const list = (data ?? []) as Row[];
    const labels = await emailsFor(admin, list.map((r) => String(r.user_id)));
    const items = list.map((r): GrantItem => ({
      grantId: String(r.id),
      userId: String(r.user_id),
      label: labels.get(String(r.user_id)) ?? String(r.user_id),
      scopeKey: String(r.scope_key),
      expiresAt: str(r.expires_at),
      reason: str(r.reason),
      createdAt: String(r.created_at),
    }));
    return { kind: "ok", value: { items, total: count ?? items.length } };
  });
}

function paidPasses(now: Date): Promise<Result<SectionPage<PaidPassItem>>> {
  return run("subscriptions-paid", async (admin) => {
    const { data, count, error } = await admin
      .from("profiles")
      .select("id, email, subscription_tier, subscription_expires_at", { count: "exact" })
      .in("subscription_tier", ["premium", "pro"])
      .or(`subscription_expires_at.is.null,subscription_expires_at.gt.${now.toISOString()}`)
      .order("subscription_expires_at", { ascending: true, nullsFirst: true })
      .limit(SUBSCRIPTION_SECTION_CAP);
    if (error) return failureOf("subscriptions-paid", error);
    const list = (data ?? []) as Row[];
    const ids = list.map((r) => String(r.id));
    const paid = new Set<string>();
    if (ids.length > 0) {
      const { data: payments, error: payError } = await admin.from("payments").select("user_id").eq("status", "paid").in("user_id", ids);
      if (payError) return failureOf("subscriptions-paid-payments", payError);
      for (const row of (payments ?? []) as Row[]) paid.add(String(row.user_id));
    }
    const items = list.map((r): PaidPassItem => ({
      userId: String(r.id),
      label: str(r.email) ?? String(r.id),
      tier: String(r.subscription_tier),
      expiresAt: str(r.subscription_expires_at),
      hasPaidPayment: paid.has(String(r.id)),
    }));
    return { kind: "ok", value: { items, total: count ?? items.length } };
  });
}

function founders(): Promise<Result<SectionPage<FounderItem>>> {
  return run("subscriptions-founders", async (admin) => {
    const { data, error } = await admin.from("staff_roles").select("user_id").eq("role", "founder").limit(SUBSCRIPTION_SECTION_CAP);
    if (error) return failureOf("subscriptions-founders", error);
    const ids = ((data ?? []) as Row[]).map((r) => String(r.user_id));
    const labels = await emailsFor(admin, ids);
    const items = ids.map((id): FounderItem => ({ userId: id, label: labels.get(id) ?? id }));
    return { kind: "ok", value: { items, total: items.length } };
  });
}

export async function loadSubscriptionOverview(now: Date = new Date()): Promise<SubscriptionOverview> {
  const [paid, complimentary, founderList, featureGrants] = await Promise.all([
    paidPasses(now),
    activeGrants("plan", now),
    founders(),
    activeGrants("feature", now),
  ]);
  return { paidPasses: paid, complimentary, founders: founderList, featureGrants };
}
