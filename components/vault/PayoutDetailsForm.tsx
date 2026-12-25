"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { messages } from "@/lib/messages";
import type { MaskedPayoutDetails, PayoutErrors, PayoutField, PayoutMethod } from "@/lib/vault/payouts";

const copy = messages.vaultPayouts;

type Props = { details: MaskedPayoutDetails | null; rules: string[] };

function Field(props: { id: PayoutField; label: string; error?: string; maxLength: number }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`payout-${props.id}`}>{props.label}</Label>
      <Input
        id={`payout-${props.id}`}
        name={props.id}
        maxLength={props.maxLength}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? `payout-${props.id}-error` : undefined}
      />
      {props.error ? (
        <p id={`payout-${props.id}-error`} className="text-xs text-caution">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}

function SavedDetails({ details, onChange, onRemove, busy }: {
  details: MaskedPayoutDetails;
  onChange: () => void;
  onRemove: () => void;
  busy: boolean;
}) {
  const payTo =
    details.method === "upi" ? details.upiId : `${details.accountMasked ?? ""}, ${details.ifsc ?? ""}`;
  return (
    <div className="space-y-2 text-sm">
      <p>
        {details.legalName}. {copy.pan} {details.panMasked}. {copy.payTo} {payTo}.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onChange}>
          {copy.change}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} disabled={busy}>
          {busy ? copy.removing : copy.remove}
        </Button>
      </div>
    </div>
  );
}

export default function PayoutDetailsForm({ details, rules }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(details === null);
  const [method, setMethod] = useState<PayoutMethod>(details?.method ?? "upi");
  const [errors, setErrors] = useState<PayoutErrors>({});
  const [busy, setBusy] = useState(false);

  async function send(init: RequestInit, done: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/vault/payout-details", init);
      const data = (await res.json()) as { ok?: boolean; error?: string; errors?: PayoutErrors };
      setErrors(data.errors ?? {});
      if (data.errors) return false;
      if (!res.ok || !data.ok) throw new Error(data.error ?? copy.saveFailed);
      toast({ title: done, variant: "success" });
      router.refresh();
      return true;
    } catch (err) {
      toast({ title: copy.saveFailed, description: err instanceof Error ? err.message : undefined, variant: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { ...Object.fromEntries(form), method, acceptRules: form.get("acceptRules") === "on" };
    const saved = await send(
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
      copy.saved,
    );
    if (saved) setEditing(false);
  }

  async function remove() {
    if (await send({ method: "DELETE" }, copy.removed)) setEditing(true);
  }

  return (
    <section aria-labelledby="vault-payout-details-heading" className="space-y-3 border-t border-hairline pt-5">
      <h2 id="vault-payout-details-heading" className="text-lg font-semibold">
        {copy.detailsTitle}
      </h2>
      <p className="max-w-prose text-sm text-fg-secondary">{copy.detailsWhy}</p>
      {!editing && details ? (
        <SavedDetails details={details} busy={busy} onChange={() => setEditing(true)} onRemove={() => void remove()} />
      ) : (
        <form onSubmit={(event) => void save(event)} className="max-w-md space-y-4" noValidate>
          <Field id="legalName" label={copy.legalName} maxLength={100} error={errors.legalName} />
          <Field id="pan" label={copy.pan} maxLength={10} error={errors.pan} />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{copy.method}</legend>
            {(["upi", "bank"] as const).map((value) => (
              <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} />
                {value === "upi" ? copy.upi : copy.bank}
              </label>
            ))}
          </fieldset>
          {method === "upi" ? (
            <Field id="upiId" label={copy.upiId} maxLength={320} error={errors.upiId} />
          ) : (
            <>
              <Field id="accountNumber" label={copy.accountNumber} maxLength={22} error={errors.accountNumber} />
              <Field id="ifsc" label={copy.ifsc} maxLength={11} error={errors.ifsc} />
            </>
          )}
          <div className="space-y-1">
            <p className="text-sm font-medium">{copy.rulesTitle}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-fg-secondary">
              {rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>
          <label className="flex min-h-11 items-start gap-2 text-sm">
            <input type="checkbox" name="acceptRules" className="mt-1" />
            {copy.acceptRules}
          </label>
          {errors.acceptRules ? <p className="text-xs text-caution">{errors.acceptRules}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? copy.saving : copy.save}
            </Button>
            {details ? (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setErrors({});
                  setMethod(details.method);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      )}
    </section>
  );
}
