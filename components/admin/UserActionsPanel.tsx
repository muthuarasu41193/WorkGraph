"use client";

import { useState } from "react";

import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { useAdminAction } from "@/components/admin/useAdminAction";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PAID_FEATURES } from "@/lib/subscription/features";
import { formFieldClasses } from "@/lib/form-field-styles";
import { cn } from "@/lib/utils";

export type ActiveGrant = { id: string; label: string; expiresAt: string | null };

type Props = { userId: string; suspended: boolean; activeGrants: ActiveGrant[] };

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="text-role-caption text-fg-secondary">{children}</label>;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-control border border-hairline bg-surface-raised p-4">
      <h3 className="mb-3 text-role-body font-medium text-fg-primary">{title}</h3>
      {children}
    </section>
  );
}

export function UserActionsPanel({ userId, suspended, activeGrants }: Props) {
  const { submit, busy, feedback } = useAdminAction(`/api/admin/users/${userId}/actions`);
  const [feature, setFeature] = useState<string>(PAID_FEATURES[0]);
  const [featureDays, setFeatureDays] = useState("");
  const [featureReason, setFeatureReason] = useState("");
  const [passDays, setPassDays] = useState("30");
  const [passReason, setPassReason] = useState("");
  const [suspendReason, setSuspendReason] = useState("");
  const [note, setNote] = useState("");
  const [extendDays, setExtendDays] = useState("7");

  const featureBody = (action: "grant_feature" | "block_feature") => ({
    action,
    feature,
    expiresInDays: featureDays ? Number(featureDays) : null,
    reason: featureReason || undefined,
  });

  return (
    <div className="space-y-4" aria-label="Actions">
      <div role="status" aria-live="polite" className="min-h-6 text-role-body-small">
        {feedback.kind === "ok" ? <span className="text-fg-primary">{feedback.message}</span> : null}
        {feedback.kind === "error" ? <span className="text-danger">{feedback.message}</span> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Grant or block a feature">
          <div className="space-y-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="a-feature">Feature</Label>
              <select id="a-feature" value={feature} onChange={(e) => setFeature(e.target.value)} className={cn(formFieldClasses, "h-10")}>
                {PAID_FEATURES.map((key) => <option key={key} value={key}>{key}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="a-feature-days">Ends after days (blank: no end date)</Label>
              <input id="a-feature-days" inputMode="numeric" value={featureDays} onChange={(e) => setFeatureDays(e.target.value.replace(/\D/g, "").slice(0, 3))} className={formFieldClasses} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="a-feature-reason">Reason (optional)</Label>
              <input id="a-feature-reason" maxLength={500} value={featureReason} onChange={(e) => setFeatureReason(e.target.value)} className={formFieldClasses} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={busy} onClick={() => submit(featureBody("grant_feature"), "Feature granted.")}>Grant feature</Button>
              <ConfirmAction
                trigger="Block feature"
                title="Block this feature?"
                description={`The user will not be able to use ${feature} until you remove the block. This is recorded in the audit log.`}
                confirmLabel="Block feature"
                disabled={busy}
                onConfirm={async () => { await submit(featureBody("block_feature"), "Feature blocked."); }}
              />
            </div>
          </div>
        </Card>

        <Card title="Complimentary Pass days">
          <div className="space-y-3">
            <p className="text-role-body-small text-fg-secondary">Gives full Pass access for a number of days. It is stored as a staff grant, not as a payment.</p>
            <div className="flex flex-col gap-1">
              <Label htmlFor="a-pass-days">Days (1 to 365)</Label>
              <input id="a-pass-days" inputMode="numeric" value={passDays} onChange={(e) => setPassDays(e.target.value.replace(/\D/g, "").slice(0, 3))} className={formFieldClasses} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="a-pass-reason">Reason (optional)</Label>
              <input id="a-pass-reason" maxLength={500} value={passReason} onChange={(e) => setPassReason(e.target.value)} className={formFieldClasses} />
            </div>
            <Button type="button" disabled={busy || !passDays} onClick={() => submit({ action: "grant_pass_days", days: Number(passDays), reason: passReason || undefined }, "Pass days granted.")}>
              Grant Pass days
            </Button>
          </div>
        </Card>

        <Card title={suspended ? "Reactivate account" : "Suspend account"}>
          {suspended ? (
            <Button type="button" disabled={busy} onClick={() => submit({ action: "reactivate" }, "Account reactivated.")}>Reactivate account</Button>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="a-suspend-reason">Reason (optional)</Label>
                <input id="a-suspend-reason" maxLength={500} value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} className={formFieldClasses} />
              </div>
              <ConfirmAction
                trigger="Suspend account"
                title="Suspend this account?"
                description="The user cannot use any paid feature until you reactivate the account. This is recorded in the audit log."
                confirmLabel="Suspend account"
                disabled={busy}
                onConfirm={async () => { await submit({ action: "suspend", reason: suspendReason || undefined }, "Account suspended."); }}
              />
            </div>
          )}
        </Card>

        <Card title="Internal note">
          <div className="space-y-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="a-note">Note (visible to staff only; never paste resume text)</Label>
              <Textarea id="a-note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <Button
              type="button"
              disabled={busy || !note.trim()}
              onClick={async () => { if (await submit({ action: "add_note", body: note }, "Note added.")) setNote(""); }}
            >
              Add note
            </Button>
          </div>
        </Card>
      </div>

      <Card title="Active grants and blocks">
        {activeGrants.length === 0 ? (
          <p className="text-role-body-small text-fg-secondary">None.</p>
        ) : (
          <>
            <div className="mb-3 flex max-w-xs flex-col gap-1">
              <Label htmlFor="a-extend-days">Extend by days</Label>
              <input id="a-extend-days" inputMode="numeric" value={extendDays} onChange={(e) => setExtendDays(e.target.value.replace(/\D/g, "").slice(0, 3))} className={formFieldClasses} />
            </div>
            <ul className="space-y-2">
              {activeGrants.map((grant) => (
                <li key={grant.id} className="flex flex-wrap items-center justify-between gap-2 text-role-body-small">
                  <span>{grant.label}</span>
                  <span className="flex gap-2">
                    {grant.expiresAt && !grant.label.startsWith("Block") ? (
                      <Button type="button" size="sm" variant="outline" disabled={busy || !extendDays} onClick={() => submit({ action: "extend_grant", grantId: grant.id, days: Number(extendDays) }, "Access extended.")}>
                        Extend
                      </Button>
                    ) : null}
                    <ConfirmAction
                      trigger="Revoke"
                      size="sm"
                      title="Revoke this grant?"
                      description={`${grant.label} will stop applying right away. This is recorded in the audit log.`}
                      confirmLabel="Revoke"
                      disabled={busy}
                      onConfirm={async () => { await submit({ action: "revoke_grant", grantId: grant.id }, "Revoked."); }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
