/**
 * Razorpay webhook processing after the signature is verified. Logic only; the database is injected.
 *
 * - Each event is recorded once by its provider event id (x-razorpay-event-id). A repeat of an event that
 *   was already handled answers 200 and does nothing. An event that failed earlier is processed again.
 * - While the event log table does not exist ("legacy mode") only successful payments are handled,
 *   exactly as before this phase.
 * - Event log problems never block a successful payment: the grant is idempotent, so it runs unrecorded.
 */
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logErrorCode } from "@/lib/security/log";

import { isBillingError } from "./errors";
import type { GrantPaymentResult } from "./handlers";
import { RefundConflictError, type RefundInput, type RefundOutcome } from "./refund";

export type WebhookEventStatus = "received" | "processed" | "ignored" | "failed";

export type RecordResult =
  | { kind: "new" }
  | { kind: "duplicate"; status: WebhookEventStatus }
  | { kind: "missing" }
  | { kind: "error" };

export type WebhookEventInput = { eventId: string; eventType: string; payloadHash: string };

export type WebhookEventStore = {
  record: (input: WebhookEventInput) => Promise<RecordResult>;
  finish: (eventId: string, status: WebhookEventStatus) => Promise<void>;
};

export type WebhookProcessDeps = {
  grant: (input: { providerOrderId: string; providerPaymentId: string }) => Promise<GrantPaymentResult>;
  events?: WebhookEventStore;
  /** Mark a payment that is still `created` as failed. Returns whether a row changed. */
  markFailed?: (providerOrderId: string) => Promise<boolean>;
  refund?: (input: RefundInput) => Promise<RefundOutcome>;
};

type Entity = Record<string, unknown>;

const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,100}$/;
const MAX_PAISE = 1_000_000_000;
const CAPTURE_EVENTS = new Set(["payment.captured", "order.paid"]);
const SOFT_ERROR_CODES = new Set(["payment_not_found", "payment_unlinked", "payment_refunded"]);

function entityOf(event: unknown, key: "payment" | "refund"): Entity | null {
  if (!event || typeof event !== "object") return null;
  const payload = (event as { payload?: unknown }).payload;
  if (!payload || typeof payload !== "object") return null;
  const wrapper = (payload as Record<string, unknown>)[key];
  const entity = wrapper && typeof wrapper === "object" ? (wrapper as { entity?: unknown }).entity : null;
  return entity && typeof entity === "object" ? (entity as Entity) : null;
}

function idOf(value: unknown): string | null {
  return typeof value === "string" && ID_PATTERN.test(value) ? value : null;
}

function paiseOf(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_PAISE ? value : null;
}

export function eventName(event: unknown): string | null {
  const name = event && typeof event === "object" ? (event as { event?: unknown }).event : null;
  return typeof name === "string" && name.length > 0 && name.length <= 100 ? name : null;
}

export function readFailedOrderId(event: unknown): string | null {
  return idOf(entityOf(event, "payment")?.order_id);
}

/** Refund fields from `refund.processed`. Null when the payload is not usable. */
export function readRefund(event: unknown): RefundInput | null {
  const refund = entityOf(event, "refund");
  const payment = entityOf(event, "payment");
  const providerPaymentId = idOf(refund?.payment_id) ?? idOf(payment?.id);
  const amountPaise = paiseOf(refund?.amount);
  if (!providerPaymentId || amountPaise === null || amountPaise === 0) return null;
  return {
    providerPaymentId,
    providerOrderId: idOf(payment?.order_id),
    amountPaise,
    cumulativePaise: paiseOf(payment?.amount_refunded),
  };
}

type Outcome = "processed" | "ignored";

async function handleRefundEvent(event: unknown, deps: WebhookProcessDeps): Promise<Outcome> {
  const input = readRefund(event);
  if (!input || !deps.refund) return "ignored";
  const outcome = await deps.refund(input);
  return outcome.kind === "not_found" || outcome.kind === "ignored" ? "ignored" : "processed";
}

async function handleCapture(
  captured: { orderId: string; paymentId: string } | null,
  deps: WebhookProcessDeps,
): Promise<Outcome> {
  if (!captured) return "ignored";
  try {
    await deps.grant({ providerOrderId: captured.orderId, providerPaymentId: captured.paymentId });
    return "processed";
  } catch (error) {
    if (isBillingError(error) && SOFT_ERROR_CODES.has(error.code)) {
      logErrorCode("billing/razorpay/webhook", error.code);
      return "ignored";
    }
    throw error;
  }
}

async function dispatch(
  name: string | null,
  event: unknown,
  captured: { orderId: string; paymentId: string } | null,
  deps: WebhookProcessDeps,
  legacy: boolean,
): Promise<Outcome> {
  if (name && CAPTURE_EVENTS.has(name)) return handleCapture(captured, deps);
  if (legacy) return "ignored";
  if (name === "payment.failed") {
    const orderId = readFailedOrderId(event);
    if (!orderId || !deps.markFailed) return "ignored";
    return (await deps.markFailed(orderId)) ? "processed" : "ignored";
  }
  // refund.created is only a request; money moves at refund.processed. refund.failed needs no change.
  if (name === "refund.processed") return handleRefundEvent(event, deps);
  return "ignored";
}

async function safeRecord(store: WebhookEventStore, input: WebhookEventInput): Promise<RecordResult> {
  try {
    return await store.record(input);
  } catch (error) {
    return isMissingRelationError(error) ? { kind: "missing" } : { kind: "error" };
  }
}

async function safeFinish(store: WebhookEventStore | undefined, eventId: string | null, status: WebhookEventStatus): Promise<void> {
  if (!store || !eventId) return;
  try {
    await store.finish(eventId, status);
  } catch {
    logErrorCode("billing/razorpay/webhook", "event_log_update_failed");
  }
}

/**
 * Handle one verified event. Resolves `{ ok: true }` when the provider can stop retrying and
 * `{ ok: false }` when it should retry. A thrown error also means "retry" (the caller answers 500).
 */
export async function processWebhookEvent(
  input: {
    event: unknown;
    captured: { orderId: string; paymentId: string } | null;
    eventId: string | null;
    payloadHash: string;
  },
  deps: WebhookProcessDeps,
): Promise<{ ok: boolean }> {
  const name = eventName(input.event);
  const isCapture = Boolean(name && CAPTURE_EVENTS.has(name));

  let recorded: RecordResult = { kind: "missing" };
  if (deps.events && input.eventId) {
    recorded = await safeRecord(deps.events, {
      eventId: input.eventId,
      eventType: name ?? "unknown",
      payloadHash: input.payloadHash,
    });
  }
  if (recorded.kind === "duplicate" && (recorded.status === "processed" || recorded.status === "ignored")) {
    return { ok: true };
  }
  if (recorded.kind === "error") {
    logErrorCode("billing/razorpay/webhook", "event_log_unavailable");
    // A real payment is never held up by the log. Anything else is retried later by the provider.
    if (!isCapture) return { ok: false };
  }
  const logged = recorded.kind === "new" || recorded.kind === "duplicate";
  const eventId = logged ? input.eventId : null;

  try {
    const outcome = await dispatch(name, input.event, input.captured, deps, recorded.kind === "missing");
    await safeFinish(deps.events, eventId, outcome);
    return { ok: true };
  } catch (error) {
    await safeFinish(deps.events, eventId, "failed");
    if (error instanceof RefundConflictError) logErrorCode("billing/razorpay/webhook", "refund_conflict");
    throw error;
  }
}
