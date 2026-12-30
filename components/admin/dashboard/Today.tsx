import Link from "next/link";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DailyView, DayRow, Metric } from "@/lib/analytics/daily-load";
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

const TIGHT = "px-1.5 text-role-body-small sm:px-4 sm:text-role-body";
const HEAD = "px-1.5 text-right sm:px-4";

export function Scorecard({ metrics, label, previous }: { metrics: Metric[]; label: string; previous: string }) {
  return (
    <Panel id="scorecard" title={`Your numbers: ${label}`} note={`Compared with ${previous}. Days start at midnight in India, and today is still running.`}>
      <div className="rounded-control border border-hairline bg-surface-raised">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="px-1.5 sm:px-4">Measure</TableHead>
              <TableHead scope="col" className={HEAD}>Chosen dates</TableHead>
              <TableHead scope="col" className={HEAD}>Before</TableHead>
              <TableHead scope="col" className={HEAD}>Change</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {metrics.map((m) => (
              <TableRow key={m.key}>
                <TableHead scope="row" className={cn(TIGHT, "whitespace-normal font-medium text-fg-primary")}>{m.label}</TableHead>
                {m.row ? (
                  <>
                    <TableCell className={cn(TIGHT, "text-right font-semibold tabular-nums md:text-role-title")}>{show(m, m.row.current)}</TableCell>
                    <TableCell className={cn(TIGHT, "text-right tabular-nums")}>{show(m, m.row.previous)}</TableCell>
                    <TableCell className={cn(TIGHT, "text-right text-fg-secondary")}>{change(m.row.current, m.row.previous)}</TableCell>
                  </>
                ) : (
                  <TableCell colSpan={3} className="text-fg-secondary">{m.unavailable ?? "Not available"}</TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Panel>
  );
}

/** On a phone only visits, signups and money are shown, so the table never scrolls sideways. */
const WIDE = "hidden md:table-cell";
const DAYS_SHOWN = 14;
const DAY_NAME = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const cell = (value: number | null) => (value === null ? "-" : value.toLocaleString("en-IN"));

export function DailyProgress({ rows, capped }: { rows: DayRow[]; capped: boolean }) {
  const columns = [
    { label: "Visits", value: (r: DayRow) => cell(r.visits) },
    { label: "Signups", value: (r: DayRow) => cell(r.signups) },
    { label: "Active", value: (r: DayRow) => cell(r.active), wide: WIDE },
    { label: "Checkouts", value: (r: DayRow) => cell(r.checkouts), wide: WIDE },
    { label: "Purchases", value: (r: DayRow) => cell(r.purchases), wide: WIDE },
    { label: "Money", value: (r: DayRow) => (r.collectedPaise === null ? "-" : formatInrPaise(r.collectedPaise)) },
  ];
  const table = (list: DayRow[]) => (
    <div className="rounded-control border border-hairline bg-surface-raised">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="px-1.5 sm:px-4">Date</TableHead>
            {columns.map((c) => <TableHead key={c.label} scope="col" className={cn(HEAD, c.wide)}>{c.label}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.map((row) => (
            <TableRow key={row.day}>
              <TableHead scope="row" className={cn(TIGHT, "font-medium text-fg-primary")}>{DAY_NAME.format(new Date(`${row.day}T00:00:00Z`))}</TableHead>
              {columns.map((c) => <TableCell key={c.label} className={cn(TIGHT, "text-right tabular-nums", c.wide)}>{c.value(row)}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
  const earlier = rows.slice(DAYS_SHOWN);
  return (
    <Panel id="daily" title="Day by day" note={capped ? "Some sources hit their row limit, so the oldest days may read low." : "Newest first."}>
      {table(rows.slice(0, DAYS_SHOWN))}
      {earlier.length > 0 ? (
        <details className="mt-3">
          <summary className="min-h-11 cursor-pointer py-2 text-role-body-small text-accent">Show {earlier.length} earlier days</summary>
          {table(earlier)}
        </details>
      ) : null}
    </Panel>
  );
}
