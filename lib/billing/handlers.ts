import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { logErrorCode, logRouteError } from "@/lib/security/log";
import { isValidationError, parseJsonBody, publicErrorResponse } from "@/lib/validation";
import {
  isVaultOrderBody,
  razorpayOrderBodySchema,
  razorpayVerifyBodySchema,
} from "@/lib/validation/billing";

import { recordEvent } from "@/lib/metrics/record";

import { CHECKOUT_CLOSED_MESSAGE, checkoutOpenFor, currencyFromHeaders, type ChargeCurrency } from "./currency";
import { BillingError, isBillingError } from "./errors";
import type { GrantResult } from "./grant";
import type { VaultGrantResult } from "./grant-vault";
import { chargeAmount, getPlan, type PassPlan } from "./plans";
import type { PlanResolution } from "./plan-source";
import { verifyPaymentSignature, verifyWebhookSignature } from "./signature";
import { processWebhookEvent, type WebhookProcessDeps } from "./webhook";
import type { VaultListingForOrder, VaultPurchaseForOrder } from "./vault-order";
import { resolveVaultOrderAmount } from "./vault-order";

const SIGN_IN = "Sign in to buy a WorkGraph Pass.";
const SIGN_IN_VAULT = "Sign in to unlock this experience.";

type SessionUser = { id: string };

export type GrantPaymentResult =
  | (GrantResult & { kind?: "pass" })
  | VaultGrantResult;

export type CreateOrderDeps = {
  getSessionUser: (request: Request) => Promise<SessionUser | null>;
  keyId: () => string;
  createOrder: (input: {
    amountPaise: number;
    currency: ChargeCurrency;
    receipt: string;
    notes: { user_id: string; plan_id: string };
  }) => Promise<{ id: string; amount: number; currency: string }>;
  insertPayment: (row: {
    id: string;
    userId: string;
    planId: string;
    amountPaise: number;
    currency: string;
    providerOrderId: string;
  }) => Promise<void>;
  loadVaultListing: (experienceId: string) => Promise<VaultListingForOrder | null>;
  loadVaultPurchase: (experienceId: string, buyerId: string) => Promise<VaultPurchaseForOrder>;
  ensurePendingVaultPurchase: (input: {
    experienceId: string;
    buyerId: string;
    amountInr: number;
    existingPurchaseId: string | null;
  }) => Promise<string>;
  attachVaultOrderReference: (input: {
    purchaseId: string;
    buyerId: string;
    providerOrderId: string;
  }) => Promise<void>;
  newId?: () => string;
  /** Where the plan and its price come from. Defaults to the built-in catalog. Never the browser. */
  resolvePlan?: (planId: string) => Promise<PlanResolution>;
};

export type VerifyDeps = {
  getSessionUser: (request: Request) => Promise<SessionUser | null>;
  keySecret: () => string;
  grant: (input: {
    providerOrderId: string;
    providerPaymentId: string;
    expectedUserId?: string;
  }) => Promise<GrantPaymentResult>;
};

export type WebhookDeps = WebhookProcessDeps & {
  webhookSecret: () => string;
};

function billingResponse(error: unknown, route: string): NextResponse {
  if (isBillingError(error)) {
    logErrorCode(route, error.code);
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (isValidationError(error)) {
    return publicErrorResponse(error, { fallback: "Invalid request." });
  }
  logRouteError(route, error);
  return NextResponse.json(
    { error: "Could not complete the payment." },
    { status: 500 },
  );
}

async function resolveOrderPlan(planId: string, deps: CreateOrderDeps): Promise<PassPlan> {
  const resolved = deps.resolvePlan
    ? await deps.resolvePlan(planId)
    : ((builtIn) => (builtIn ? ({ kind: "ok", plan: builtIn } as const) : ({ kind: "unknown" } as const)))(getPlan(planId));
  if (resolved.kind === "unavailable") {
    throw new BillingError("Payments are not available right now.", 503, "plans_unavailable");
  }
  if (resolved.kind === "unknown") {
    throw new BillingError("That plan is not available.", 400, "unknown_plan");
  }
  return resolved.plan;
}

function assertCheckoutOpen(currency: ChargeCurrency): void {
  if (!checkoutOpenFor(currency)) {
    throw new BillingError(CHECKOUT_CLOSED_MESSAGE, 403, "country_unavailable");
  }
}

async function createPassOrder(
  userId: string,
  planId: string,
  currency: ChargeCurrency,
  deps: CreateOrderDeps,
): Promise<NextResponse> {
  assertCheckoutOpen(currency);
  const plan = await resolveOrderPlan(planId, deps);
  const amount = chargeAmount(plan, currency);
  const keyId = deps.keyId().trim();
  if (!keyId) {
    throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  }

  const id = (deps.newId ?? (() => crypto.randomUUID()))();
  const created = await deps.createOrder({
    amountPaise: amount,
    currency,
    receipt: id,
    notes: { user_id: userId, plan_id: plan.id },
  });
  if (created.amount !== amount || created.currency !== currency) {
    throw new BillingError("Could not start the payment. Please try again.", 502, "amount_mismatch");
  }

  await deps.insertPayment({
    id,
    userId,
    planId: plan.id,
    amountPaise: amount,
    currency,
    providerOrderId: created.id,
  });

  return NextResponse.json({
    kind: "pass",
    orderId: created.id,
    amount,
    currency,
    keyId,
  });
}

export type VaultCheckoutSession = {
  kind: "vault";
  experienceId: string;
  orderId: string;
  amount: number;
  currency: ChargeCurrency;
  keyId: string;
};

export type VaultCheckoutDeps = Pick<
  CreateOrderDeps,
  | "keyId"
  | "createOrder"
  | "insertPayment"
  | "loadVaultListing"
  | "loadVaultPurchase"
  | "ensurePendingVaultPurchase"
  | "attachVaultOrderReference"
  | "newId"
>;

/** Create a Razorpay order for a vault unlock. Amount comes from the listing price. */
export async function createVaultCheckoutSession(
  userId: string,
  experienceId: string,
  currency: ChargeCurrency,
  deps: VaultCheckoutDeps,
): Promise<VaultCheckoutSession> {
  assertCheckoutOpen(currency);
  const keyId = deps.keyId().trim();
  if (!keyId) {
    throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  }

  const listing = await deps.loadVaultListing(experienceId);
  const purchase = await deps.loadVaultPurchase(experienceId, userId);
  const resolved = resolveVaultOrderAmount({ buyerId: userId, listing, purchase, currency });

  const purchaseId = await deps.ensurePendingVaultPurchase({
    experienceId: resolved.experienceId,
    buyerId: userId,
    // The purchase row records the listing's rupee price, whichever currency is charged.
    amountInr: Math.round(listing?.priceInr ?? 0),
    existingPurchaseId: resolved.existingPurchaseId,
  });

  const id = (deps.newId ?? (() => crypto.randomUUID()))();
  const created = await deps.createOrder({
    amountPaise: resolved.amountPaise,
    currency: resolved.currency,
    receipt: id,
    notes: { user_id: userId, plan_id: resolved.planId },
  });
  if (created.amount !== resolved.amountPaise || created.currency !== resolved.currency) {
    throw new BillingError("Could not start the payment. Please try again.", 502, "amount_mismatch");
  }

  await deps.attachVaultOrderReference({
    purchaseId,
    buyerId: userId,
    providerOrderId: created.id,
  });

  await deps.insertPayment({
    id,
    userId,
    planId: resolved.planId,
    amountPaise: resolved.amountPaise,
    currency: resolved.currency,
    providerOrderId: created.id,
  });

  return {
    kind: "vault",
    experienceId: resolved.experienceId,
    orderId: created.id,
    amount: resolved.amountPaise,
    currency: resolved.currency,
    keyId,
  };
}

export async function handleCreateOrder(request: Request, deps: CreateOrderDeps): Promise<NextResponse> {
  const route = "billing/razorpay/order";
  try {
    const body = await parseJsonBody(request, razorpayOrderBodySchema);
    const user = await deps.getSessionUser(request);
    if (!user) {
      const message = isVaultOrderBody(body) ? SIGN_IN_VAULT : SIGN_IN;
      return NextResponse.json({ error: message }, { status: 401 });
    }

    if (isVaultOrderBody(body)) {
      const checkout = await createVaultCheckoutSession(user.id, body.experienceId, currencyFromHeaders(request.headers), deps);
      return NextResponse.json(checkout);
    }
    return await createPassOrder(user.id, body.planId, currencyFromHeaders(request.headers), deps);
  } catch (error) {
    return billingResponse(error, route);
  }
}

export async function handleVerifyPayment(request: Request, deps: VerifyDeps): Promise<NextResponse> {
  const route = "billing/razorpay/verify";
  try {
    const user = await deps.getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: SIGN_IN }, { status: 401 });
    }
    const body = await parseJsonBody(request, razorpayVerifyBodySchema);
    const secret = deps.keySecret().trim();
    if (!secret) {
      throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
    }
    const valid = verifyPaymentSignature({
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
      keySecret: secret,
    });
    if (!valid) {
      throw new BillingError("Payment could not be verified.", 400, "razorpay_signature_invalid");
    }
    const result = await deps.grant({
      providerOrderId: body.razorpay_order_id,
      providerPaymentId: body.razorpay_payment_id,
      expectedUserId: user.id,
    });
    if (result.kind === "vault") {
      return NextResponse.json({
        ok: true,
        kind: "vault",
        unlocked: true,
        experienceId: result.experienceId,
      });
    }
    return NextResponse.json({
      ok: true,
      kind: "pass",
      grantedUntil: result.grantedUntil,
    });
  } catch (error) {
    return billingResponse(error, route);
  }
}

type CapturedPayment = { orderId: string; paymentId: string };

export function readCapturedPayment(event: unknown): CapturedPayment | null {
  if (!event || typeof event !== "object") return null;
  const row = event as { event?: unknown; payload?: unknown };
  if (row.event !== "payment.captured" && row.event !== "order.paid") return null;
  const payload = row.payload;
  if (!payload || typeof payload !== "object") return null;
  const paymentEntity = (payload as { payment?: { entity?: { id?: unknown; order_id?: unknown } } }).payment
    ?.entity;
  const orderEntity = (payload as { order?: { entity?: { id?: unknown } } }).order?.entity;
  const paymentId = paymentEntity?.id;
  const orderId = paymentEntity?.order_id ?? orderEntity?.id;
  if (typeof paymentId !== "string" || !paymentId) return null;
  if (typeof orderId !== "string" || !orderId) return null;
  return { orderId, paymentId };
}

export async function handleWebhook(request: Request, deps: WebhookDeps): Promise<NextResponse> {
  const route = "billing/razorpay/webhook";
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  const secret = deps.webhookSecret().trim();
  if (!secret || !verifyWebhookSignature(raw, signature, secret)) {
    logErrorCode(route, "razorpay_webhook_invalid");
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  let event: unknown;
  try {
    event = JSON.parse(raw) as unknown;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const headerId = request.headers.get("x-razorpay-event-id")?.trim() ?? "";
  const eventId = headerId.length > 0 && headerId.length <= 200 ? headerId : null;

  try {
    const result = await processWebhookEvent(
      {
        event,
        captured: readCapturedPayment(event),
        eventId,
        payloadHash: createHash("sha256").update(raw, "utf8").digest("hex"),
      },
      deps,
    );
    if (!result.ok) {
      return NextResponse.json({ error: "Could not record the payment." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isBillingError(error)) {
      logErrorCode(route, error.code);
      return NextResponse.json({ error: "Could not record the payment." }, { status: 500 });
    }
    logRouteError(route, error);
    return NextResponse.json({ error: "Could not record the payment." }, { status: 500 });
  }
}
