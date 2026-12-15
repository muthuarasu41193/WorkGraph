"use client";

import { useState } from "react";

import { useAdminAction } from "@/components/admin/useAdminAction";
import { Button } from "@/components/ui/button";
import { SANE_MAX_PRICE_CENTS } from "@/lib/admin/catalog-schemas";
import { formFieldClasses } from "@/lib/form-field-styles";

export type PlanEditorRow = {
  key: string;
  name: string;
  description: string;
  tier: "free" | "premium" | "pro";
  priceUsdCents: number;
  durationDays: number | null;
  visible: boolean;
  active: boolean;
  sort: number;
};

const dollars = (cents: number) => (cents / 100).toFixed(2);
const toCents = (text: string) => Math.round(Number(text) * 100);

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-role-caption text-fg-secondary">{label}</label>
      {children}
    </div>
  );
}

function PlanForm({ plan, submit, busy }: { plan: PlanEditorRow; submit: (body: Record<string, unknown>, message: string) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description);
  const [price, setPrice] = useState(dollars(plan.priceUsdCents));
  const [days, setDays] = useState(String(plan.durationDays ?? ""));
  const [sort, setSort] = useState(String(plan.sort));
  const [visible, setVisible] = useState(plan.visible);
  const [active, setActive] = useState(plan.active);
  const [confirmHigh, setConfirmHigh] = useState(false);
  const premium = plan.tier === "premium";
  const high = premium && toCents(price) > SANE_MAX_PRICE_CENTS;
  const id = (part: string) => `pl-${plan.key}-${part}`;

  return (
    <form
      aria-label={`Edit plan ${plan.key}`}
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const body: Record<string, unknown> = { action: "update", key: plan.key, name, description, visible, sort: Number(sort) };
        if (premium) {
          Object.assign(body, { priceUsdCents: toCents(price), durationDays: Number(days), active, confirmHighPrice: confirmHigh });
        }
        await submit(body, `Saved ${plan.key}.`);
      }}
    >
      <Field id={id("name")} label="Name"><input id={id("name")} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={formFieldClasses} /></Field>
      <Field id={id("sort")} label="Order on the page"><input id={id("sort")} type="number" step={1} value={sort} onChange={(e) => setSort(e.target.value)} className={formFieldClasses} /></Field>
      <div className="sm:col-span-2">
        <Field id={id("desc")} label="Description"><input id={id("desc")} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={formFieldClasses} /></Field>
      </div>
      {premium ? (
        <>
          <Field id={id("price")} label="Price in US dollars"><input id={id("price")} type="number" min={0} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} className={formFieldClasses} /></Field>
          <Field id={id("days")} label="Length in days"><input id={id("days")} type="number" min={1} max={3650} step={1} required value={days} onChange={(e) => setDays(e.target.value)} className={formFieldClasses} /></Field>
        </>
      ) : null}
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <label className="flex items-center gap-2 text-role-body-small"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Shown on the pricing page</label>
        {premium ? <label className="flex items-center gap-2 text-role-body-small"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> For sale</label> : null}
        {high ? <label className="flex items-center gap-2 text-role-body-small text-danger"><input type="checkbox" checked={confirmHigh} onChange={(e) => setConfirmHigh(e.target.checked)} /> I mean to charge more than ${SANE_MAX_PRICE_CENTS / 100}</label> : null}
        <Button type="submit" disabled={busy}>Save {plan.key}</Button>
      </div>
    </form>
  );
}

function CreateForm({ submit, busy }: { submit: (body: Record<string, unknown>, message: string) => Promise<boolean>; busy: boolean }) {
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [days, setDays] = useState("");
  const [confirmHigh, setConfirmHigh] = useState(false);
  const high = toCents(price) > SANE_MAX_PRICE_CENTS;
  return (
    <form
      aria-label="Create a Pass plan"
      className="grid gap-3 rounded-control border border-hairline p-4 sm:grid-cols-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const saved = await submit(
          { action: "create", key, name, priceUsdCents: toCents(price), durationDays: Number(days), confirmHighPrice: confirmHigh },
          "Plan created. It is switched off until you turn on For sale.",
        );
        if (saved) { setKey(""); setName(""); setPrice(""); setDays(""); setConfirmHigh(false); }
      }}
    >
      <Field id="pl-new-key" label="Key (lowercase, e.g. pass_14)"><input id="pl-new-key" required pattern="[a-z][a-z0-9_]{1,31}" value={key} onChange={(e) => setKey(e.target.value)} className={formFieldClasses} /></Field>
      <Field id="pl-new-name" label="Name"><input id="pl-new-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={formFieldClasses} /></Field>
      <Field id="pl-new-price" label="Price in US dollars"><input id="pl-new-price" type="number" min={1} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} className={formFieldClasses} /></Field>
      <Field id="pl-new-days" label="Length in days"><input id="pl-new-days" type="number" min={1} max={3650} step={1} required value={days} onChange={(e) => setDays(e.target.value)} className={formFieldClasses} /></Field>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
        {high ? <label className="flex items-center gap-2 text-role-body-small text-danger"><input type="checkbox" checked={confirmHigh} onChange={(e) => setConfirmHigh(e.target.checked)} /> I mean to charge more than ${SANE_MAX_PRICE_CENTS / 100}</label> : null}
        <Button type="submit" disabled={busy}>Create plan</Button>
      </div>
    </form>
  );
}

export function PlanEditor({ plans, canEdit }: { plans: PlanEditorRow[]; canEdit: boolean }) {
  const { submit, busy, feedback } = useAdminAction("/api/admin/plans");
  return (
    <div className="space-y-6">
      <div role="status" aria-live="polite" className="min-h-6 text-role-body-small">
        {feedback.kind === "ok" ? <span>{feedback.message}</span> : null}
        {feedback.kind === "error" ? <span className="text-danger">{feedback.message}</span> : null}
      </div>
      {canEdit ? <CreateForm submit={submit} busy={busy} /> : null}
      <ul className="space-y-4" aria-label="Plans">
        {plans.map((plan) => (
          <li key={plan.key} className="rounded-control border border-hairline p-4">
            <h2 className="text-role-subheading text-fg-primary">
              {plan.name} <span className="text-role-caption text-fg-secondary">({plan.key}, {plan.tier})</span>
            </h2>
            <p className="mb-3 text-role-body-small text-fg-secondary">
              {plan.tier === "premium"
                ? `$${dollars(plan.priceUsdCents)}, ${plan.durationDays ?? "?"} days, ${plan.active ? "for sale" : "not for sale"}, ${plan.visible ? "shown" : "hidden"}.`
                : plan.tier === "free" ? "The free plan. Set its limits on the Features page." : "A profile flag. It cannot be bought."}
            </p>
            {canEdit ? <PlanForm plan={plan} submit={submit} busy={busy} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
