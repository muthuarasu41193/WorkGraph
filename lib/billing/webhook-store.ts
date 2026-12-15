/** Service-role storage for webhook events, failed payments and refunds. Server-only. */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { BillingError } from "./errors";
import type { PaidCoverage, RefundDeps, RefundPayment, RefundUpdate } from "./refund";
import type { RecordResult, WebhookEventInput, WebhookEventStatus, WebhookEventStore } from "./webhook";

const REFUND_COLUMNS =
  "id, user_id, plan_id, amount_paise, currency, provider_order_id, provider_payment_id, status, granted_until, refunded_at, refund_amount_paise";

type Row = Record<string, unknown>;

function admin() {
  const client = createSupabaseAdminClient();
  if (!client) throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  return client;
}

function fail(): never {
  throw new BillingError("Could not record the event.", 500, "webhook_store_failed");
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

function mapRefundRow(row: Row): RefundPayment | null {
  const status = text(row.status);
  if (status !== "created" && status !== "paid" && status !== "failed" && status !== "refunded") return null;
  if (typeof row.id !== "string" || typeof row.plan_id !== "string" || typeof row.provider_order_id !== "string") return null;
  if (typeof row.amount_paise !== "number" || typeof row.currency !== "string") return null;
  return {
    id: row.id,
    userId: text(row.user_id),
    planId: row.plan_id,
    amountPaise: row.amount_paise,
    currency: row.currency,
    providerOrderId: row.provider_order_id,
    providerPaymentId: text(row.provider_payment_id),
    status,
    grantedUntil: text(row.granted_until),
    refundedAt: text(row.refunded_at),
    refundAmountPaise: typeof row.refund_amount_paise === "number" ? row.refund_amount_paise : null,
  };
}

export const supabaseWebhookEvents: WebhookEventStore = {
  async record(input: WebhookEventInput): Promise<RecordResult> {
    const client = admin();
    const { error } = await client.from("payment_webhook_events").insert({
      provider: "razorpay",
      event_id: input.eventId,
      event_type: input.eventType.slice(0, 100),
      payload_hash: input.payloadHash,
      status: "received",
    });
    if (!error) return { kind: "new" };
    if (isMissingRelationError(error)) return { kind: "missing" };
    if ((error as { code?: string }).code !== "23505") return { kind: "error" };
    const { data, error: readError } = await client
      .from("payment_webhook_events")
      .select("status")
      .eq("provider", "razorpay")
      .eq("event_id", input.eventId)
      .maybeSingle();
    if (readError || !data) return { kind: "error" };
    const status = text((data as Row).status) as WebhookEventStatus | null;
    return status ? { kind: "duplicate", status } : { kind: "error" };
  },

  async finish(eventId: string, status: WebhookEventStatus): Promise<void> {
    const { error } = await admin()
      .from("payment_webhook_events")
      .update({ status, processed_at: new Date().toISOString() })
      .eq("provider", "razorpay")
      .eq("event_id", eventId);
    if (error) fail();
  },
};

/** A payment that never completed. Only a row still `created` changes; paid rows are never downgraded. */
export async function markPaymentFailed(providerOrderId: string): Promise<boolean> {
  const { data, error } = await admin()
    .from("payments")
    .update({ status: "failed", updated_at: new Date().toISOString() })
    .eq("provider_order_id", providerOrderId)
    .eq("status", "created")
    .select("id");
  if (error) fail();
  return Array.isArray(data) && data.length > 0;
}

async function findTarget(providerPaymentId: string, providerOrderId: string | null): Promise<RefundPayment | null> {
  const client = admin();
  const byPayment = await client.from("payments").select(REFUND_COLUMNS).eq("provider_payment_id", providerPaymentId).maybeSingle();
  if (byPayment.error) fail();
  if (byPayment.data) return mapRefundRow(byPayment.data as Row);
  if (!providerOrderId) return null;
  const byOrder = await client.from("payments").select(REFUND_COLUMNS).eq("provider_order_id", providerOrderId).maybeSingle();
  if (byOrder.error) fail();
  return byOrder.data ? mapRefundRow(byOrder.data as Row) : null;
}

async function updateRefund(update: RefundUpdate): Promise<RefundPayment | null> {
  const values: Row = {
    status: update.status,
    refund_amount_paise: update.refundAmountPaise,
    refunded_at: update.refundedAt,
    updated_at: new Date().toISOString(),
  };
  if (update.providerPaymentId) values.provider_payment_id = update.providerPaymentId;
  const { data, error } = await admin()
    .from("payments")
    .update(values)
    .eq("id", update.rowId)
    .eq("status", update.expectStatus)
    .select(REFUND_COLUMNS)
    .maybeSingle();
  if (error) fail();
  return data ? mapRefundRow(data as Row) : null;
}

async function revertRefund(before: RefundPayment, after: RefundPayment): Promise<void> {
  const { error } = await admin()
    .from("payments")
    .update({
      status: before.status,
      refund_amount_paise: before.refundAmountPaise,
      refunded_at: before.refundedAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", after.id)
    .eq("status", after.status);
  if (error) fail();
}

async function listOtherPaid(userId: string, excludeRowId: string): Promise<PaidCoverage[]> {
  const { data, error } = await admin()
    .from("payments")
    .select("plan_id, granted_until")
    .eq("user_id", userId)
    .eq("status", "paid")
    .neq("id", excludeRowId)
    .limit(200);
  if (error) fail();
  return ((data ?? []) as Row[]).flatMap((row) =>
    typeof row.plan_id === "string" ? [{ planId: row.plan_id, grantedUntil: text(row.granted_until) }] : [],
  );
}

async function lowerExpiry(userId: string, expected: Date, next: Date): Promise<boolean> {
  const { data, error } = await admin()
    .from("profiles")
    .update({ subscription_expires_at: next.toISOString() })
    .eq("id", userId)
    .eq("subscription_expires_at", expected.toISOString())
    .select("id");
  if (error) fail();
  return Array.isArray(data) && data.length > 0;
}

export type RefundStore = Pick<RefundDeps, "findTarget" | "updateRefund" | "revertRefund" | "listOtherPaid" | "lowerExpiry">;

export const supabaseRefundStore: RefundStore = { findTarget, updateRefund, revertRefund, listOtherPaid, lowerExpiry };
