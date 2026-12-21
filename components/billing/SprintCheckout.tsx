"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatChargeLine, formatInrPaise, formatListedPrice } from "@/lib/billing/inr";
import { SPRINT_CHARGE, SPRINT_DAYS } from "@/lib/billing/sprint";

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
const SCRIPT_WAIT_MS = 8000;

type Order = { orderId?: string; amount?: number; currency?: string; keyId?: string; error?: string };
type Success = { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string };
type Razorpay = new (options: Record<string, unknown>) => {
  open: () => void;
  on: (event: "payment.failed", handler: () => void) => void;
};

const razorpay = () => (window as Window & { Razorpay?: Razorpay }).Razorpay;

async function waitForRazorpay(): Promise<Razorpay | undefined> {
  const started = Date.now();
  while (!razorpay() && Date.now() - started < SCRIPT_WAIT_MS) {
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  return razorpay();
}

async function postJson<T>(url: string, body: unknown): Promise<{ ok: boolean; data: T }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: response.ok, data: (await response.json()) as T };
}

/** One-time Company Sprint. The server sets the amount and checks the payment signature. */
export function SprintCheckout({
  companySlug,
  companyName,
  signedIn,
  loginHref,
}: {
  companySlug: string;
  companyName: string;
  signedIn: boolean;
  loginHref: string;
}) {
  const router = useRouter();
  const [loadScript, setLoadScript] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const fail = (message: string) => {
    setError(message);
    setBusy(false);
  };

  async function verify(payment: Success) {
    try {
      const { ok, data } = await postJson<{ ok?: boolean; error?: string }>("/api/billing/razorpay/verify", payment);
      if (!ok || !data.ok) return fail(data.error ?? "Payment could not be verified.");
      setDone(true);
      setBusy(false);
      router.refresh();
    } catch {
      fail("We could not confirm the payment yet. Reload this page in a minute before paying again.");
    }
  }

  async function buy() {
    setError(null);
    setBusy(true);
    setLoadScript(true);
    try {
      const [{ ok, data: order }, Ctor] = await Promise.all([
        postJson<Order>("/api/billing/razorpay/order", { kind: "sprint", companySlug }),
        waitForRazorpay(),
      ]);
      if (!ok) return fail(order.error ?? "Could not start checkout.");
      if (!Ctor || !order.orderId || !order.keyId) return fail("Checkout could not load. Try again.");
      if (order.amount !== SPRINT_CHARGE.totalPaise || order.currency !== "INR") {
        return fail("Checkout could not be started.");
      }
      const checkout = new Ctor({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "WorkGraph",
        description: `Company Sprint: ${companyName}, ${SPRINT_DAYS} days`,
        order_id: order.orderId,
        handler: (payment: Success) => void verify(payment),
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.on("payment.failed", () => fail("Payment was not completed."));
      checkout.open();
    } catch {
      fail("Could not start checkout.");
    }
  }

  return (
    <div className="space-y-2 rounded-xl border bg-card p-5">
      {loadScript ? <Script src={CHECKOUT_SRC} strategy="afterInteractive" /> : null}
      <h2 className="text-lg font-semibold">Company Sprint: {companyName}</h2>
      <p>
        {formatListedPrice(SPRINT_CHARGE.basePaise)} for {SPRINT_DAYS} days. You will be charged{" "}
        {formatChargeLine(SPRINT_CHARGE.basePaise)}.
      </p>
      <p className="text-sm text-muted-foreground">
        Opens every {companyName} question and checklist, the full Countdown for {companyName} jobs, and up to 100
        answer feedbacks on them. No other company. Practice questions are written by WorkGraph and were not
        asked by {companyName}. One-time payment, no auto-renewal.
      </p>
      {done ? (
        <p role="status">Payment received. {companyName} is open.</p>
      ) : signedIn ? (
        <Button type="button" className="min-h-11" disabled={busy} onClick={() => void buy()}>
          {busy ? "Opening checkout..." : `Pay ${formatInrPaise(SPRINT_CHARGE.totalPaise)}`}
        </Button>
      ) : (
        <Button asChild variant="secondary" className="min-h-11">
          <Link href={loginHref}>Sign in to buy</Link>
        </Button>
      )}
      <p className="text-sm text-muted-foreground">
        <Link href="/legal/terms#payments-and-refunds" className="underline">
          Payments and refunds
        </Link>
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
