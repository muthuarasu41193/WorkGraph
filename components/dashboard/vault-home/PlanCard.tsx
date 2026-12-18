import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { AccountUsageRow } from "@/lib/billing/account-load";

export type PlanSummary = {
  headline: string | null;
  isFree: boolean;
  usage: AccountUsageRow[] | null;
  passes: { id: string; label: string; price: string; days: number }[];
  priceNote: string;
};

function UsageRow({ row }: { row: AccountUsageRow }) {
  const capped = row.limit > 0;
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between gap-3 text-role-body-small">
        <span className="text-ink">{row.label}</span>
        <span className="text-ink-muted">{capped ? `${row.used} of ${row.limit}` : row.usage}</span>
      </div>
      {capped ? (
        <progress className="mt-1 h-1.5 w-full accent-accent" max={row.limit} value={Math.min(row.used, row.limit)} aria-label={`${row.label}: ${row.usage}`} />
      ) : null}
    </li>
  );
}

/** The signed-in plan, this month's credits and what a Pass costs. */
export function PlanCard({ plan }: { plan: PlanSummary }) {
  const capped = plan.usage?.filter((row) => row.limit > 0) ?? [];
  return (
    <aside aria-labelledby="plan-heading" className="self-start rounded-card border border-hairline bg-surface-raised p-5">
      <h2 id="plan-heading" className="text-role-subheading">Your plan and credits</h2>
      <p className="mt-1 text-role-body-small text-ink-muted">{plan.headline ?? "Your plan could not be loaded."}</p>

      {capped.length ? (
        <>
          <ul className="mt-3 divide-y divide-hairline">
            {capped.map((row) => (
              <UsageRow key={row.feature} row={row} />
            ))}
          </ul>
          <p className="text-role-caption text-ink-muted">Credits reset on the first of each month.</p>
        </>
      ) : null}

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {plan.passes.map((pass) => (
          <li key={pass.id} className="rounded-control border border-hairline p-3">
            <span className="block text-role-caption text-ink-muted">{pass.label}</span>
            <span className="block text-role-title text-ink">{pass.price}</span>
            <span className="block text-role-caption text-ink-muted">{pass.days} days, no renewal</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-role-caption text-ink-muted">{plan.priceNote}</p>

      <Button asChild className="mt-3 w-full">
        <Link href="/account/subscription">{plan.isFree ? "Get a Pass" : "Manage plan"}</Link>
      </Button>
    </aside>
  );
}
