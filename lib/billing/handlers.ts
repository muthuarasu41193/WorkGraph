import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { logErrorCode, logRouteError } from "@/lib/security/log";
import { isValidationError, parseJsonBody, publicErrorResponse } from "@/lib/validation";
import {
  isSprintOrderBody,
  isVaultOrderBody,
  razorpayOrderBodySchema,
  razorpayVerifyBodySchema,
} from "@/lib/validation/billing";

import { recordEvent } from "@/lib/metrics/record";

import { BillingError, isBillingError } from "./errors";
import type { GrantResult } from "./grant";
import type { VaultGrantResult } from "./grant-vault";
import { getPlan, type PassPlan } from "./plans";
import { buyingOpenFrom, CHECKOUT_CLOSED_MESSAGE } from "./region";
import type { PlanResolution } from "./plan-source";
import { verifyPaymentSignature, verifyWebhookSignature } from "./signature";
import { SPRINT_CHARGE, sprintPlanId, type SprintGrantResult } from "./sprint";
import { processWebhookEvent, type WebhookProcessDeps } from "./webhook";
import type { VaultListingForOrder, VaultPurchaseForOrder } from "./vault-order";
import { resolveVaultOrderAmount } from "./vault-order";

const SIGN_IN = "Sign in to buy a WorkGraph Pass.";
const SIGN_IN_VAULT = "Sign in to unlock this experience.";
const SIGN_IN_SPRINT = "Sign in to buy a Company Sprint.";

type SessionUser = { id: string };

export type GrantPaymentResult =
  | (GrantResult & { kind?: "pass" })
  | VaultGrantResult
  | SprintGrantResult;

export type CreateOrderDeps = {
  getSessionUser: (request: Request) => Promise<SessionUser | null>;
  keyId: () => string;
  createOrder: (input: {
    amountPaise: number;
    currency: "INR";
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
  /** Company Sprint checks. Absent means Sprints are not sold. */
  sprint?: {
    /** The paywall switch is on and the Phase 4 tables exist. */
    selling: () => Promise<boolean>;
    companyExists: (companySlug: string) => Promise<boolean>;
    /** Why this person should not pay: they already have what they would buy. */
    alreadyOpen: (userId: string, companySlug: string) => Promise<"pass" | "sprint" | "refused" | null>;
  };
};

export type VerifyDeps = {
  getSessionUser: (request: Request) => Promise<SessionUser | null>;
  keySecret: () => string;
  /** Resolves only when Razorpay has the money for this payment. */
  confirmCapture: (input: { orderId: string; paymentId: string }) => Promise<void>;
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

function assertBuyingOpen(open: boolean): void {
  if (!open) {
    throw new BillingError(CHECKOUT_CLOSED_MESSAGE, 403, "country_unavailable");
  }
}

async function createPassOrder(
  userId: string,
  planId: string,
  buyingOpen: boolean,
  deps: CreateOrderDeps,
): Promise<NextResponse> {
  assertBuyingOpen(buyingOpen);
  const plan = await resolveOrderPlan(planId, deps);
  const keyId = deps.keyId().trim();
  if (!keyId) {
    throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  }

  const id = (deps.newId ?? (() => crypto.randomUUID()))();
  const created = await deps.createOrder({
    amountPaise: plan.amountPaise,
    currency: plan.currency,
    receipt: id,
    notes: { user_id: userId, plan_id: plan.id },
  });
  if (created.amount !== plan.amountPaise || created.currency !== plan.currency) {
    throw new BillingError("Could not start the payment. Please try again.", 502, "amount_mismatch");
  }

  await deps.insertPayment({
    id,
    userId,
    planId: plan.id,
    amountPaise: plan.amountPaise,
    currency: plan.currency,
    providerOrderId: created.id,
  });
  await recordEvent("pass_checkout_started", userId, { plan: plan.id });

  return NextResponse.json({
    kind: "pass",
    orderId: created.id,
    amount: plan.amountPaise,
    currency: plan.currency,
    keyId,
  });
}

export type VaultCheckoutSession = {
  kind: "vault";
  experienceId: string;
  orderId: string;
  amount: number;
  currency: "INR";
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
  buyingOpen: boolean,
  deps: VaultCheckoutDeps,
): Promise<VaultCheckoutSession> {
  assertBuyingOpen(buyingOpen);
  const keyId = deps.keyId().trim();
  if (!keyId) {
    throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  }

  const listing = await deps.loadVaultListing(experienceId);
  const purchase = await deps.loadVaultPurchase(experienceId, userId);
  const resolved = resolveVaultOrderAmount({ buyerId: userId, listing, purchase });

  const purchaseId = await deps.ensurePendingVaultPurchase({
    experienceId: resolved.experienceId,
    buyerId: userId,
    // The purchase row records the listing's rupee price; the charge adds GST on top.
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

/** The amount is the server's constant. The browser only names a company. */
async function createSprintOrder(
  userId: string,
  companySlug: string,
  buyingOpen: boolean,
  deps: CreateOrderDeps,
): Promise<NextResponse> {
  if (!deps.sprint || !(await deps.sprint.selling())) {
    throw new BillingError("Company Sprint is not on sale.", 403, "sprint_closed");
  }
  assertBuyingOpen(buyingOpen);
  if (!(await deps.sprint.companyExists(companySlug))) {
    throw new BillingError("That company is not available.", 400, "unknown_company");
  }
  const open = await deps.sprint.alreadyOpen(userId, companySlug);
  if (open === "refused") {
    throw new BillingError("Company Sprint cannot be bought on your account right now.", 403, "sprint_refused");
  }
  if (open) {
    const message =
      open === "pass"
        ? "Your Pass already opens every company. There is nothing more to buy."
        : "Your Sprint for this company is still running.";
    throw new BillingError(message, 409, "already_open");
  }
  const keyId = deps.keyId().trim();
  if (!keyId) {
    throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  }

  const id = (deps.newId ?? (() => crypto.randomUUID()))();
  const planId = sprintPlanId(companySlug);
  const amountPaise = SPRINT_CHARGE.totalPaise;
  const created = await deps.createOrder({
    amountPaise,
    currency: "INR",
    receipt: id,
    notes: { user_id: userId, plan_id: planId },
  });
  if (created.amount !== amountPaise || created.currency !== "INR") {
    throw new BillingError("Could not start the payment. Please try again.", 502, "amount_mismatch");
  }
  await deps.insertPayment({ id, userId, planId, amountPaise, currency: "INR", providerOrderId: created.id });
  return NextResponse.json({ kind: "sprint", orderId: created.id, amount: amountPaise, currency: "INR", keyId });
}

export async function handleCreateOrder(request: Request, deps: CreateOrderDeps): Promise<NextResponse> {
  const route = "billing/razorpay/order";
  try {
    const body = await parseJsonBody(request, razorpayOrderBodySchema);
    const user = await deps.getSessionUser(request);
    if (!user) {
      const message = isVaultOrderBody(body) ? SIGN_IN_VAULT : isSprintOrderBody(body) ? SIGN_IN_SPRINT : SIGN_IN;
      return NextResponse.json({ error: message }, { status: 401 });
    }

    if (isVaultOrderBody(body)) {
      const checkout = await createVaultCheckoutSession(user.id, body.experienceId, buyingOpenFrom(request.headers), deps);
      return NextResponse.json(checkout);
    }
    if (isSprintOrderBody(body)) {
      return await createSprintOrder(user.id, body.companySlug, buyingOpenFrom(request.headers), deps);
    }
    return await createPassOrder(user.id, body.planId, buyingOpenFrom(request.headers), deps);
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
    await deps.confirmCapture({ orderId: body.razorpay_order_id, paymentId: body.razorpay_payment_id });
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
    if (result.kind === "sprint") {
      return NextResponse.json({
        ok: true,
        kind: "sprint",
        companySlug: result.companySlug,
        grantedUntil: result.grantedUntil,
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
