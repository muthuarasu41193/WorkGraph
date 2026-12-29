import Link from "next/link";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DailyView, Metric } from "@/lib/analytics/daily-load";
import { formatInrPaise } from "@/lib/billing/inr";
import { cn } from "@/lib/utils";

import { Panel } from "./Panel";

export function Attention({ view }: { view: DailyView }) {
  const q = view.queues;
  const queues = [
    { n: q.guideReports, label: "Vault guide reports to review", href: "/admin/vault-reports" },
    { n: q.refundRequests, label: "Refund requests waiting", href: "/admin/vault-refunds" },
    { n: q.payoutsDue, label: "Sellers ready to be paid", href: "/admin/vault-payouts" },
    { n: q.submissions, label: "Debriefs waiting for review", href: "/admin/debriefs" },
    { n: q.takedowns, label: "Takedown requests open", href: "/admin/debriefs" },
    { n: q.failedPayments7, label: "Failed payments, last 7 days", href: "/admin/payments?status=failed" },
    { n: view.passes.kind === "ok" ? view.passes.value.expiring7 : null, label: "Paid Passes ending within 7 days", href: "/admin/subscriptions" },
    { n: q.messages7, label: "Contact messages, last 7 days", href: "#messages" },
  ];
  const items = queues.filter((item) => (item.n ?? 0) > 0);
  const unchecked = queues.filter((item) => item.n === null);
  const budgetHigh = view.aiBudgetPercent !== null && view.aiBudgetPercent >= 80;
  const broken = view.sources.filter((s) => s.state === "missing" || s.state === "error").length;

  return (
    <Panel id="attention" title="Needs your attention">
      {items.length === 0 && unchecked.length === 0 && !budgetHigh && broken === 0 ? (
        <p className="text-role-body text-fg-secondary">Nothing is waiting on you.</p>
      ) : (
        <ul className="divide-y divide-hairline rounded-control border border-hairline bg-surface-raised">
          {items.map((item) => (
            <li key={item.label}>
              <Link href={item.href} className="flex min-h-11 items-center gap-4 px-4 py-2 hover:bg-surface-hover">
                <span className="w-10 text-right text-role-title tabular-nums text-accent">{item.n}</span>
                <span className="text-role-body">{item.label}</span>
              </Link>
            </li>
          ))}
          {unchecked.length > 0 ? (
            <li className="px-4 py-3 text-role-body text-danger">Could not check: {unchecked.map((item) => item.label.toLowerCase()).join(", ")}. Refresh to try again.</li>
          ) : null}
          {budgetHigh ? <li className="px-4 py-3 text-role-body text-danger">AI spend is at {view.aiBudgetPercent}% of this month&apos;s budget.</li> : null}
          {broken > 0 ? (
            <li>
              <a href="#tracking" className="flex min-h-11 items-center px-4 py-2 text-role-body text-danger hover:bg-surface-hover">
                {broken === 1 ? "1 data source is not recording." : `${broken} data sources are not recording.`} See tracking.
              </a>
            </li>
          ) : null}
        </ul>
      )}
    </Panel>
  );
}

const show = (metric: Metric, value: number) => (metric.money ? formatInrPaise(value) : value.toLocaleString("en-IN"));

function change(now: number, before: number): string {
  if (before === 0) return now === 0 ? "No change" : "New";
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? "No change" : `${pct > 0 ? "Up" : "Down"} ${Math.abs(pct)}%`;
}

/** On a phone only Today, 7 days and 30 days are shown, so the table never scrolls sideways. */
const WIDE = "hidden md:table-cell";
const COLUMNS = [{ label: "Today" }, { label: "Yesterday", wide: WIDE }, { label: "7 days" }, { label: "Change", wide: WIDE }, { label: "30 days" }];
const TIGHT = "px-1.5 text-role-body-small sm:px-4 sm:text-role-body";

export function Scorecard({ metrics }: { metrics: Metric[] }) {
  return (
    <Panel id="scorecard" title="Your numbers" note="Days start at midnight in India. The change column compares the last 7 days with the 7 before.">
      <div className="rounded-control border border-hairline bg-surface-raised">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="px-1.5 sm:px-4">Measure</TableHead>
              {COLUMNS.map((c) => <TableHead key={c.label} scope="col" className={cn("px-1.5 text-right sm:px-4", c.wide)}>{c.label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {metrics.map((m) => (
              <TableRow key={m.key}>
                <TableHead scope="row" className={cn(TIGHT, "whitespace-normal font-medium text-fg-primary")}>{m.label}</TableHead>
                {m.row ? (
                  <>
                    <TableCell className={cn(TIGHT, "text-right font-semibold tabular-nums md:text-role-title")}>{show(m, m.row.today)}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", WIDE)}>{show(m, m.row.yesterday)}</TableCell>
                    <TableCell className={cn(TIGHT, "text-right tabular-nums")}>{show(m, m.row.d7)}</TableCell>
                    <TableCell className={cn("text-right text-fg-secondary", WIDE)}>{change(m.row.d7, m.row.prev7)}</TableCell>
                    <TableCell className={cn(TIGHT, "text-right tabular-nums")}>{show(m, m.row.d30)}</TableCell>
                  </>
                ) : (
                  <TableCell colSpan={5} className="text-fg-secondary">{m.unavailable ?? "Not available"}</TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Panel>
  );
}
