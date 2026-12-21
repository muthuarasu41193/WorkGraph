/**
 * Server-only data for /account/subscription. Everything is read for the session user id that the
 * caller passes in. There is no way to name another user here.
 */
import { supabaseAccessDb } from "@/lib/access/db";
import { getUserEntitlements } from "@/lib/access";
import { readCatalog } from "@/lib/plans/catalog";
import { logRouteError } from "@/lib/security/log";
import { checkSubscription } from "@/lib/subscription/index";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import {
  describePlanStatus,
  describeUsage,
  toPaymentRow,
  type PaymentRowInput,
  type PaymentRowView,
  type PlanStatus,
} from "./account-view";
import { getPlan } from "./plans";
import { paywallActive } from "./sprint-store";

export const PAYMENT_HISTORY_LIMIT = 50;

export type AccountUsageRow = { feature: string; label: string; usage: string; used: number; limit: number; resetsAt: string | null };

export type AccountView = {
  status: PlanStatus;
  /** Null when usage could not be read. */
  usage: AccountUsageRow[] | null;
  /** Null when payments could not be read. */
  payments: PaymentRowView[] | null;
};

type Row = Record<string, unknown>;

async function readPaymentRows(userId: string): Promise<PaymentRowInput[] | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const base = await admin
    .from("payments")
    .select("id, plan_id, amount_paise, currency, status, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(PAYMENT_HISTORY_LIMIT);
  if (base.error) {
    logRouteError("account/payments", base.error);
    return null;
  }
  // Refund amounts exist only after the phase 5 SQL. Before that this read fails and is skipped.
  const refunds = await admin
    .from("payments")
    .select("id, refund_amount_paise")
    .eq("user_id", userId)
    .not("refund_amount_paise", "is", null)
    .limit(PAYMENT_HISTORY_LIMIT);
  const refundById = new Map<string, number>();
  if (!refunds.error) {
    for (const row of (refunds.data ?? []) as Row[]) {
      if (typeof row.id === "string" && typeof row.refund_amount_paise === "number") refundById.set(row.id, row.refund_amount_paise);
    }
  }
  return ((base.data ?? []) as Row[]).flatMap((row) =>
    typeof row.id === "string" && typeof row.plan_id === "string" && typeof row.amount_paise === "number" && typeof row.created_at === "string"
      ? [{
          id: row.id,
          planId: row.plan_id,
          amountPaise: row.amount_paise,
          currency: typeof row.currency === "string" ? row.currency : "INR",
          status: typeof row.status === "string" ? row.status : "",
          createdAt: row.created_at,
          refundAmountPaise: refundById.get(row.id) ?? null,
        }]
      : [],
  );
}

async function planNames(): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  try {
    const catalog = await readCatalog();
    if (catalog.kind === "ok") for (const plan of catalog.value.plans) names.set(plan.key, plan.name);
  } catch {
    // fall back to the built-in names below
  }
  return names;
}

export async function loadAccountView(userId: string, now: Date = new Date()): Promise<AccountView> {
  const [subscription, grants, entitlements, paymentRows, names, sellingSprints] = await Promise.all([
    checkSubscription(userId),
    supabaseAccessDb.readGrants(userId),
    getUserEntitlements(userId).catch(() => null),
    readPaymentRows(userId),
    planNames(),
    paywallActive(),
  ]);

  const founder = entitlements ? Object.values(entitlements).some((entitlement) => entitlement.tier === "founder") : false;
  const status = describePlanStatus({
    founder,
    subscription,
    grants: grants.kind === "ok" ? grants.value : [],
    now,
  });
  const usage = entitlements
    ? Object.entries(entitlements)
        // The countdown limit is not enforced while the paywall is off, so it is not shown.
        .filter(([feature]) => feature !== "countdown" || sellingSprints)
        .map(([feature, entitlement]) => ({
        feature,
        resetsAt: entitlement.resetsAt,
        used: entitlement.used,
        limit: entitlement.limit,
        ...describeUsage(feature, entitlement.used, entitlement.limit),
      }))
    : null;
  const payments = paymentRows
    ? paymentRows.map((row) => toPaymentRow(row, names.get(row.planId) ?? getPlan(row.planId)?.label ?? null))
    : null;
  return { status, usage, payments };
}
