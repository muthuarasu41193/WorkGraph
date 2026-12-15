import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import type { PlanState } from "@/lib/admin/plan-state";
import type { StaffRole } from "@/lib/access/types";
import type { Result } from "@/lib/admin/store";

export function PageHeader({ title, intro }: { title: string; intro?: string }) {
  return (
    <header className="mb-6 space-y-2">
      <h1 className="text-role-heading text-fg-primary">{title}</h1>
      {intro ? <p className="max-w-2xl text-role-body text-fg-secondary">{intro}</p> : null}
    </header>
  );
}

/** Shown when a new admin table does not exist yet. Reads and actions refuse until the SQL is applied. */
export function SetupNotice({ what }: { what?: string }) {
  return (
    <div role="status" className="mb-6 rounded-control border border-hairline bg-surface-sunken p-4 text-role-body-small text-fg-primary">
      <p className="font-medium">Apply the SQL bundle first</p>
      <p className="mt-1 text-fg-secondary">
        {what ? `${what} needs` : "This part of the admin panel needs"} database tables that have not been created yet. Run
        <code className="mx-1 rounded bg-surface-raised px-1">supabase/founder-panel-run-now.sql</code>
        in the Supabase SQL editor (see the founder panel runbook), then reload. Until then, changes are refused.
      </p>
    </div>
  );
}

export function LoadNotice({ what }: { what: string }) {
  return (
    <p role="status" className="mb-4 rounded-control border border-hairline p-3 text-role-body-small text-danger">
      Could not load {what}. Try again in a moment.
    </p>
  );
}

/** Renders a section result: the content, the setup notice or the load error. */
export function Section<T>({ result, what, children }: { result: Result<T>; what: string; children: (value: T) => ReactNode }) {
  if (result.kind === "missing") return <SetupNotice what={what} />;
  if (result.kind === "error") return <LoadNotice what={what} />;
  return <>{children(result.value)}</>;
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-control border border-hairline bg-surface-raised p-4">
      <p className="text-role-caption text-fg-secondary">{label}</p>
      <p className="mt-1 text-role-title text-fg-primary">{value}</p>
      {note ? <p className="mt-1 text-role-caption text-fg-secondary">{note}</p> : null}
    </div>
  );
}

const PLAN_LABEL: Record<PlanState, string> = { paid: "Paid Pass", complimentary: "Complimentary", expired: "Expired", free: "Free" };

export function PlanBadge({ state }: { state: PlanState }) {
  return <Badge variant={state === "free" || state === "expired" ? "outline" : "secondary"}>{PLAN_LABEL[state]}</Badge>;
}

export function RoleBadge({ role }: { role: StaffRole | null }) {
  if (!role) return <span className="text-fg-secondary">User</span>;
  return <Badge variant={role === "founder" ? "default" : "secondary"}>{role[0].toUpperCase() + role.slice(1)}</Badge>;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}
