"use client";

import { useState } from "react";

import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { useAdminAction } from "@/components/admin/useAdminAction";
import { Button } from "@/components/ui/button";
import { formFieldClasses } from "@/lib/form-field-styles";

export type FeatureEditorRow = { key: string; name: string; enabled: boolean; aiCreditCost: number; inCode: boolean; inCatalog: boolean };
export type PlanColumn = { key: string; name: string };
export type LimitCell = { planKey: string; featureKey: string; limit: number | null };

type Submit = (body: Record<string, unknown>, message: string) => Promise<boolean>;

function LimitInput({ cell, submit, busy, canEdit }: { cell: LimitCell; submit: Submit; busy: boolean; canEdit: boolean }) {
  const [value, setValue] = useState(cell.limit === null ? "" : String(cell.limit));
  if (!canEdit) return <span>{cell.limit === null ? "built-in" : cell.limit < 0 ? "unlimited" : cell.limit}</span>;
  const id = `lim-${cell.planKey}-${cell.featureKey}`;
  return (
    <form
      className="flex items-center gap-1"
      aria-label={`Limit for ${cell.featureKey} on ${cell.planKey}`}
      onSubmit={async (event) => {
        event.preventDefault();
        await submit({ action: "set_limit", planKey: cell.planKey, featureKey: cell.featureKey, limit: Number(value) }, "Limit saved.");
      }}
    >
      <label htmlFor={id} className="sr-only">Uses per month for {cell.featureKey} on {cell.planKey}</label>
      <input id={id} type="number" min={-1} max={1000000} step={1} required placeholder="built-in" value={value} onChange={(e) => setValue(e.target.value)} className={`${formFieldClasses} w-24`} />
      <Button type="submit" size="sm" variant="outline" disabled={busy || value === ""}>Save</Button>
    </form>
  );
}

function RegisterForm({ submit, busy }: { submit: Submit; busy: boolean }) {
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  return (
    <form
      aria-label="Register a feature key"
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await submit({ action: "register", key, name }, "Feature key registered in the catalog.")) { setKey(""); setName(""); }
      }}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="ft-new-key" className="text-role-caption text-fg-secondary">Key (lowercase, e.g. interview_coach)</label>
        <input id="ft-new-key" required pattern="[a-z][a-z0-9_]{1,63}" value={key} onChange={(e) => setKey(e.target.value)} className={formFieldClasses} />
      </div>
      <div className="flex min-w-48 flex-col gap-1">
        <label htmlFor="ft-new-name" className="text-role-caption text-fg-secondary">Name</label>
        <input id="ft-new-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={formFieldClasses} />
      </div>
      <Button type="submit" disabled={busy}>Register</Button>
    </form>
  );
}

export function FeatureEditor(props: {
  features: FeatureEditorRow[];
  plans: PlanColumn[];
  cells: LimitCell[];
  canEdit: boolean;
  limitsEditable: boolean;
}) {
  const { features, plans, cells, canEdit, limitsEditable } = props;
  const { submit, busy, feedback } = useAdminAction("/api/admin/features");
  return (
    <div className="space-y-8">
      <div role="status" aria-live="polite" className="min-h-6 text-role-body-small">
        {feedback.kind === "ok" ? <span>{feedback.message}</span> : null}
        {feedback.kind === "error" ? <span className="text-danger">{feedback.message}</span> : null}
      </div>
      {canEdit ? (
        <section className="space-y-2">
          <h2 className="text-role-subheading text-fg-primary">Register a feature key</h2>
          <p className="max-w-2xl text-role-body-small text-fg-secondary">
            This only adds a row to the catalog. It does not make anything in the product use the key: a developer still has to call
            <code className="mx-1">canUse</code> for it in the feature&apos;s route. See docs/superpowers/plans/add-a-feature.md.
          </p>
          <RegisterForm submit={submit} busy={busy} />
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-role-subheading text-fg-primary">Features</h2>
        <ul className="divide-y divide-hairline rounded-control border border-hairline" aria-label="Features">
          {features.map((feature) => (
            <li key={feature.key} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <span className="text-role-body text-fg-primary">
                {feature.name} <span className="text-role-caption text-fg-secondary">({feature.key})</span>
                <span className="ml-2 text-role-caption text-fg-secondary">
                  {feature.enabled ? "On" : "Off"}, AI credit cost {feature.aiCreditCost}
                  {feature.inCode ? "" : ", not used by any code yet"}
                  {feature.inCatalog ? "" : ", in code but not in the catalog"}
                </span>
              </span>
              {canEdit && feature.inCatalog ? (
                <span className="flex flex-wrap items-center gap-2">
                  {feature.enabled ? (
                    <ConfirmAction
                      trigger="Switch off"
                      size="sm"
                      title={`Switch off ${feature.name}?`}
                      description="Everyone except the founder loses access to this feature immediately. This is recorded in the audit log."
                      confirmLabel="Switch off"
                      disabled={busy}
                      onConfirm={async () => { await submit({ action: "set_enabled", key: feature.key, enabled: false }, "Feature switched off."); }}
                    />
                  ) : (
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => submit({ action: "set_enabled", key: feature.key, enabled: true }, "Feature switched on.")}>Switch on</Button>
                  )}
                  <CreditCost feature={feature} submit={submit} busy={busy} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="text-role-caption text-fg-secondary">The AI credit cost is stored for reporting. Nothing in the product reads it yet.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-role-subheading text-fg-primary">Limits per plan (uses per month)</h2>
        <p className="max-w-2xl text-role-body-small text-fg-secondary">
          Use -1 for unlimited and 0 for not included. A blank cell means no row is saved, so the built-in value from code applies.
          Changes apply to new checks within about half a minute.
        </p>
        {!limitsEditable ? <p className="text-role-body-small text-fg-secondary">Editing limits needs the SQL bundle first.</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-role-body-small">
            <caption className="sr-only">Monthly limit for each feature on each plan</caption>
            <thead>
              <tr>
                <th scope="col" className="p-2">Feature</th>
                {plans.map((plan) => <th key={plan.key} scope="col" className="p-2">{plan.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {features.filter((f) => f.inCatalog).map((feature) => (
                <tr key={feature.key} className="border-t border-hairline">
                  <th scope="row" className="p-2 font-normal">{feature.name}</th>
                  {plans.map((plan) => {
                    const cell = cells.find((c) => c.planKey === plan.key && c.featureKey === feature.key) ?? { planKey: plan.key, featureKey: feature.key, limit: null };
                    return <td key={plan.key} className="p-2"><LimitInput cell={cell} submit={submit} busy={busy} canEdit={canEdit && limitsEditable} /></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function CreditCost({ feature, submit, busy }: { feature: FeatureEditorRow; submit: Submit; busy: boolean }) {
  const [cost, setCost] = useState(String(feature.aiCreditCost));
  return (
    <form
      className="flex items-center gap-1"
      aria-label={`AI credit cost for ${feature.key}`}
      onSubmit={async (event) => {
        event.preventDefault();
        await submit({ action: "set_credit_cost", key: feature.key, cost: Number(cost) }, "Credit cost saved.");
      }}
    >
      <label htmlFor={`cost-${feature.key}`} className="sr-only">AI credit cost for {feature.key}</label>
      <input id={`cost-${feature.key}`} type="number" min={0} max={1000} step={1} required value={cost} onChange={(e) => setCost(e.target.value)} className={`${formFieldClasses} w-20`} />
      <Button type="submit" size="sm" variant="outline" disabled={busy}>Save cost</Button>
    </form>
  );
}
