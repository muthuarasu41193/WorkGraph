"use client";

import { useState } from "react";

import { useAdminAction } from "@/components/admin/useAdminAction";
import { Button } from "@/components/ui/button";
import type { Assumptions } from "@/lib/analytics/assumptions";
import { formFieldClasses } from "@/lib/form-field-styles";

function Field({ id, label, hint, children }: { id: string; label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-role-caption text-fg-secondary">{label}</label>
      {children}
      <p className="text-role-caption text-fg-secondary">{hint}</p>
    </div>
  );
}

/** Founder only. The server checks the role again; this form is just the way in. */
export function AssumptionsForm({ values }: { values: Assumptions }) {
  const { submit, busy, feedback } = useAdminAction("/api/admin/analytics/assumptions");
  const [fee, setFee] = useState(String(values.paymentFeePercent));
  const [fixed, setFixed] = useState(String(values.paymentFixedFeeInr));
  const [rate, setRate] = useState(String(values.usdInrRate));

  return (
    <form
      aria-label="Cost assumptions"
      className="grid gap-4 sm:grid-cols-3"
      onSubmit={async (event) => {
        event.preventDefault();
        await submit(
          { paymentFeePercent: Number(fee), paymentFixedFeeInr: Number(fixed), usdInrRate: Number(rate) },
          "Saved. Every estimate on this page now uses these numbers.",
        );
      }}
    >
      <Field id="as-fee" label="Payment fee, percent of each payment" hint="0 to 20. Check your Razorpay rate.">
        <input id="as-fee" type="number" min={0} max={20} step="0.001" required value={fee} onChange={(e) => setFee(e.target.value)} className={formFieldClasses} />
      </Field>
      <Field id="as-fixed" label="Fixed fee per payment, rupees" hint="0 to 1000. Usually 0.">
        <input id="as-fixed" type="number" min={0} max={1000} step="0.01" required value={fixed} onChange={(e) => setFixed(e.target.value)} className={formFieldClasses} />
      </Field>
      <Field id="as-rate" label="Rupees per US dollar" hint="1 to 1000. Used only to show dollar figures.">
        <input id="as-rate" type="number" min={1} max={1000} step="0.0001" required value={rate} onChange={(e) => setRate(e.target.value)} className={formFieldClasses} />
      </Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" disabled={busy}>Save assumptions</Button>
        <p role="status" aria-live="polite" className={feedback.kind === "error" ? "text-role-body-small text-danger" : "text-role-body-small text-fg-secondary"}>
          {feedback.kind === "idle" ? "" : feedback.message}
        </p>
      </div>
    </form>
  );
}
