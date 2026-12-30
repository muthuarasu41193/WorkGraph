import { BillingError } from "./errors";

const ORDERS_URL = "https://api.razorpay.com/v1/orders";
const PAYMENTS_URL = "https://api.razorpay.com/v1/payments";

/**
 * Capture every payment on our orders, whatever the dashboard is set to. A payment left only
 * "authorized" is refunded by Razorpay. 7200 minutes is the longest window it allows.
 */
const AUTO_CAPTURE = {
  capture: "automatic",
  capture_options: { automatic_expiry_period: 7200, manual_expiry_period: 7200, refund_speed: "normal" },
} as const;

export type RazorpayOrderInput = {
  /** Paise: the listed price plus GST. */
  amountPaise: number;
  currency: "INR";
  receipt: string;
  notes: { user_id: string; plan_id: string };
};

export type RazorpayOrderResult = {
  id: string;
  amount: number;
  currency: string;
};

function basicAuth(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, "utf8").toString("base64")}`;
}

/**
 * Create a Razorpay order with fetch + HTTP Basic auth.
 * Notes carry the internal user id and plan id only. Never resume text, email, or phone.
 */
export async function createRazorpayOrder(
  input: RazorpayOrderInput & { keyId: string; keySecret: string },
  fetchImpl: typeof fetch = fetch,
): Promise<RazorpayOrderResult> {
  if (!input.keyId || !input.keySecret) {
    throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  }
  if (input.receipt.length > 40) {
    throw new BillingError("Could not start the payment. Please try again.", 500, "razorpay_order_failed");
  }

  const body = {
    amount: input.amountPaise,
    currency: input.currency,
    receipt: input.receipt,
    notes: {
      user_id: input.notes.user_id,
      plan_id: input.notes.plan_id,
    },
    payment: AUTO_CAPTURE,
  };

  let response: Response;
  try {
    response = await fetchImpl(ORDERS_URL, {
      method: "POST",
      headers: {
        Authorization: basicAuth(input.keyId, input.keySecret),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new BillingError("Could not start the payment. Please try again.", 502, "razorpay_order_failed");
  }

  const text = await response.text();
  if (!response.ok) {
    throw new BillingError("Could not start the payment. Please try again.", 502, "razorpay_order_failed");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new BillingError("Could not start the payment. Please try again.", 502, "razorpay_order_failed");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new BillingError("Could not start the payment. Please try again.", 502, "razorpay_order_failed");
  }
  const row = parsed as Record<string, unknown>;
  const id = row.id;
  const amount = row.amount;
  const currency = row.currency;
  if (typeof id !== "string" || !id || typeof amount !== "number" || typeof currency !== "string") {
    throw new BillingError("Could not start the payment. Please try again.", 502, "razorpay_order_failed");
  }
  if (amount !== input.amountPaise || currency !== input.currency) {
    throw new BillingError("Could not start the payment. Please try again.", 502, "amount_mismatch");
  }
  return { id, amount, currency };
}

type FetchedPayment = { orderId: string; status: string; amount: number; currency: string };

async function requestPayment(
  url: string,
  authorization: string,
  fetchImpl: typeof fetch,
  body?: { amount: number; currency: string },
): Promise<FetchedPayment | null> {
  try {
    const response = await fetchImpl(url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return null;
    const row = (await response.json()) as Record<string, unknown> | null;
    const { order_id: orderId, status, amount, currency } = row ?? {};
    if (typeof orderId !== "string" || typeof status !== "string") return null;
    if (typeof amount !== "number" || typeof currency !== "string") return null;
    return { orderId, status, amount, currency };
  } catch {
    return null;
  }
}

/**
 * Resolve only when the money for this payment is collected. An authorized payment is captured
 * here. Anything uncertain throws, so nothing is unlocked; the captured webhook unlocks it later.
 */
export async function ensurePaymentCaptured(
  input: { paymentId: string; orderId: string; keyId: string; keySecret: string },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!input.keyId || !input.keySecret) {
    throw new BillingError("Payments are not available right now.", 503, "billing_unconfigured");
  }
  const authorization = basicAuth(input.keyId, input.keySecret);
  const url = `${PAYMENTS_URL}/${encodeURIComponent(input.paymentId)}`;
  const pending = () =>
    new BillingError(
      "Your payment is still being confirmed. Please do not pay again; check back in a few minutes.",
      502,
      "capture_pending",
    );

  let payment = await requestPayment(url, authorization, fetchImpl);
  if (!payment) throw pending();
  if (payment.orderId === input.orderId && payment.status === "authorized") {
    const { amount, currency } = payment;
    // Fetch again when the capture call fails: Razorpay may have captured it in the meantime.
    payment =
      (await requestPayment(`${url}/capture`, authorization, fetchImpl, { amount, currency })) ??
      (await requestPayment(url, authorization, fetchImpl));
    if (!payment || payment.status === "authorized") throw pending();
  }
  if (payment.orderId !== input.orderId || payment.status !== "captured") {
    throw new BillingError("Payment was not completed.", 409, "payment_not_collected");
  }
}
