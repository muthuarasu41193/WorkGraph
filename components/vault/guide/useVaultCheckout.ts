"use client";

import { useState } from "react";

import { toast } from "@/hooks/use-toast";
import { chargeBreakdownFromRupees } from "@/lib/billing/inr";

const STILL_CONFIRMING =
  "Your payment is still being confirmed. Please do not pay again; check back in a few minutes.";

export const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

type CheckoutPayload = {
  kind?: string;
  experienceId?: string;
  orderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
};

type RazorpaySuccess = {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", handler: () => void) => void;
};

type RazorpayCheckout = {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
};

function checkoutCtor(): RazorpayCheckout["Razorpay"] | undefined {
  return (window as Window & RazorpayCheckout).Razorpay;
}

async function waitForCheckout(timeoutMs: number): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (checkoutCtor()) return true;
    await new Promise((resolve) => {
      window.setTimeout(resolve, 50);
    });
  }
  return Boolean(checkoutCtor());
}

type Guide = { id: string; company: string; role: string; price_inr: number };

/** Buying one guide. The server decides what unlocks; this only reloads the page after it has. */
export function useVaultCheckout(experience: Guide, isLoggedIn: boolean) {
  const [purchasing, setPurchasing] = useState(false);
  const [loadScript, setLoadScript] = useState(false);

  function unlocked() {
    toast({
      title: "Unlocked!",
      description: "You now have full access to this experience.",
      variant: "success",
    });
    window.location.reload();
  }

  async function verifyPayment(response: RazorpaySuccess) {
    const res = await fetch("/api/billing/razorpay/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; unlocked?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      throw new Error(typeof data.error === "string" ? data.error : "Payment could not be verified.");
    }
    unlocked();
  }

  function openCheckout(checkout: CheckoutPayload) {
    const Ctor = checkoutCtor();
    if (!Ctor || !checkout.orderId || !checkout.keyId || checkout.amount == null || !checkout.currency) {
      throw new Error("Checkout could not load. Try again.");
    }
    const expectedPaise = chargeBreakdownFromRupees(experience.price_inr).totalPaise;
    if (checkout.amount !== expectedPaise || checkout.currency !== "INR") {
      throw new Error("Checkout could not be started.");
    }
    const instance = new Ctor({
      key: checkout.keyId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: "WorkGraph",
      description: `${experience.company} — ${experience.role}`,
      order_id: checkout.orderId,
      handler: (response: RazorpaySuccess) => {
        void verifyPayment(response)
          .catch((err: unknown) => {
            // Money may already have left the buyer, so a failure here must never be silent.
            toast({
              title: "Payment received, not yet confirmed",
              // A network or unreadable reply carries no message meant for the buyer.
              description:
                err instanceof Error && err.name === "Error" ? err.message : STILL_CONFIRMING,
              variant: "error",
            });
          })
          .finally(() => setPurchasing(false));
      },
      modal: {
        ondismiss: () => setPurchasing(false),
      },
    });
    instance.on("payment.failed", () => {
      toast({
        title: "Could not unlock",
        description: "Payment was not completed.",
        variant: "error",
      });
      setPurchasing(false);
    });
    instance.open();
  }

  async function unlock() {
    if (!isLoggedIn) {
      window.location.href = `/login?next=/interview-vault/${experience.id}`;
      return;
    }
    setPurchasing(true);
    setLoadScript(true);
    try {
      const [res] = await Promise.all([
        fetch(`/api/vault/experiences/${experience.id}/purchase`, { method: "POST" }),
        waitForCheckout(8000),
      ]);
      const data = (await res.json()) as {
        ok?: boolean;
        unlocked?: boolean;
        error?: string;
        checkout?: CheckoutPayload;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Could not start checkout.");
      }
      if (data.unlocked) {
        unlocked();
        return;
      }
      if (!data.checkout) {
        throw new Error(data.error ?? "Payment verification is required before this content can be unlocked.");
      }
      openCheckout(data.checkout);
    } catch (err) {
      toast({
        title: "Could not unlock",
        description: err instanceof Error ? err.message : "Purchase failed",
        variant: "error",
      });
      setPurchasing(false);
    }
  }

  return { purchasing, loadScript, unlock };
}
