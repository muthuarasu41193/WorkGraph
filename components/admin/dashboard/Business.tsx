import Link from "next/link";
import type { ReactNode } from "react";

import { AnalyticsChart } from "@/components/admin/AnalyticsChart";
import { Stat } from "@/components/admin/AdminBits";
import type { DailyView, Point } from "@/lib/analytics/daily-load";
import { formatInrPaise } from "@/lib/billing/inr";

import { Panel, when } from "./Panel";

const total = (points: Point[]) => points.reduce((n, p) => n + p.value, 0);
const signed = (paise: number) => (paise < 0 ? `-${formatInrPaise(-paise)}` : formatInrPaise(paise));

function Chart({ title, points, label }: { title: string; points: Point[] | null; label: string }) {
  return (
    <div className="min-w-0 rounded-control border border-hairline bg-surface-raised p-4">
      <h3 className="mb-2 text-role-body font-medium">{title}</h3>
      {points ? (
        <AnalyticsChart data={points} valueLabel={label} height={200} summary={`${title}. Total ${total(points).toLocaleString("en-IN")}. Latest day ${points.at(-1)?.value ?? 0}.`} />
      ) : (
        <p className="text-role-body-small text-fg-secondary">Not recording yet. See tracking below.</p>
      )}
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 px-4 py-2 ${strong ? "text-role-title" : "text-role-body"}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

export function MoneyPanel({ view, label }: { view: DailyView; label: string }) {
  const m = view.money;
  return (
    <Panel id="money" title={`Money: ${label}`} note="An estimate of what is left after tax, fees, AI and sellers. Hosting, database and other bills are not taken out.">
      {m ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <dl className="divide-y divide-hairline self-start rounded-control border border-hairline bg-surface-raised">
            <Line label="Collected from buyers" value={formatInrPaise(m.collectedPaise)} />
            <Line label="Refunds" value={signed(-m.refundPaise)} />
            <Line label="GST to pay" value={signed(-m.gstPaise)} />
            <Line label="Payment provider fees" value={signed(-m.feePaise)} />
            <Line label="AI cost" value={signed(-m.aiPaise)} />
            <Line label="Vault sellers' share" value={signed(-m.sellerPaise)} />
            <Line label="Left for you" value={signed(m.keptPaise)} strong />
          </dl>
          <Chart title={view.chartsPadded ? "Money collected per day (₹), the 7 days to the last chosen date" : "Money collected per day (₹)"} points={view.revenueByDay} label="Rupees" />
        </div>
      ) : (
        <p className="text-role-body text-fg-secondary">Payments could not be read.</p>
      )}
      {view.runRatePaise !== null ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Stat label="Monthly run rate" value={formatInrPaise(view.runRatePaise)} note="Pass sales of the last 30 days, without GST. Passes are one-time, so this is not MRR." />
          <Stat label="Yearly run rate" value={formatInrPaise(view.runRatePaise * 12)} note="The monthly figure × 12" />
        </div>
      ) : null}
    </Panel>
  );
}

function Rows({ items, empty }: { items: { key: string; left: ReactNode; right: ReactNode }[]; empty: string }) {
  if (items.length === 0) return <p className="px-4 py-3 text-role-body-small text-fg-secondary">{empty}</p>;
  return (
    <ul className="divide-y divide-hairline">
      {items.map((item) => (
        <li key={item.key} className="flex items-center justify-between gap-3 px-4 py-2 text-role-body-small">
          <span className="min-w-0 truncate">{item.left}</span>
          <span className="shrink-0 tabular-nums text-fg-secondary">{item.right}</span>
        </li>
      ))}
    </ul>
  );
}

function Box({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="min-w-0 rounded-control border border-hairline bg-surface-raised">
      <h3 className="border-b border-hairline px-4 py-2 text-role-body font-medium">{title}</h3>
      {children}
    </div>
  );
}

export function GrowthPanel({ view }: { view: DailyView }) {
  return (
    <Panel id="growth" title="Visitors and signups">
      <div className="grid gap-4 lg:grid-cols-2">
        <Chart title={view.chartsPadded ? "Visits per day, the 7 days to the last chosen date" : "Visits per day"} points={view.visitsByDay} label="Visits" />
        <Chart title={view.chartsPadded ? "Signups per day, the 7 days to the last chosen date" : "Signups per day"} points={view.signupsByDay} label="Signups" />
        <Box title="Where visitors came from, chosen dates">
          {view.visitSources ? (
            <Rows empty="No visits from a source counted yet." items={view.visitSources.map((s) => ({ key: s.source, left: s.source, right: s.visits.toLocaleString("en-IN") }))} />
          ) : (
            <p className="px-4 py-3 text-role-body-small text-fg-secondary">Not recording yet.</p>
          )}
          <p className="border-t border-hairline px-4 py-3 text-role-body-small text-fg-secondary">
            WhatsApp and many apps do not say where a click came from, so those show as Direct. Add a tag to links you share to name them:
            getworkgraph.com/?utm_source=whatsapp
          </p>
        </Box>
        <Box title="From signup to purchase, chosen dates">
          {view.funnel ? (
            <Rows empty="Nothing recorded yet." items={view.funnel.map((s) => ({ key: s.event, left: s.stage, right: s.users.toLocaleString("en-IN") }))} />
          ) : (
            <p className="px-4 py-3 text-role-body-small text-fg-secondary">Not recording yet.</p>
          )}
        </Box>
        <Box title="Most viewed pages, chosen dates">
          {view.topPages ? (
            <Rows empty="No views counted yet." items={view.topPages.map((p) => ({ key: p.path, left: p.path, right: p.views.toLocaleString("en-IN") }))} />
          ) : (
            <p className="px-4 py-3 text-role-body-small text-fg-secondary">Not recording yet.</p>
          )}
        </Box>
      </div>
    </Panel>
  );
}

export function CustomersPanel({ view }: { view: DailyView }) {
  const p = view.passes.kind === "ok" ? view.passes.value : null;
  const n = (value: number | null | undefined) => (value === null || value === undefined ? "Not available" : value.toLocaleString("en-IN"));
  return (
    <Panel id="customers" title="Your customers">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Accounts" value={n(view.users)} note="Everyone who signed up" />
        <Stat label="Paying Pass holders" value={n(p?.paid)} note="Active Pass with a payment" />
        <Stat label="Free access given" value={n(p ? p.manual + (p.complimentary ?? 0) : null)} note="Set by hand or complimentary" />
        <Stat label="Waitlist" value={n(view.queues.waitlist)} />
      </div>
    </Panel>
  );
}

const userLink = (id: string | null, label: string) =>
  id ? <Link href={`/admin/users/${id}`} className="text-accent underline-offset-4 hover:underline">{label}</Link> : label;

export function RecentPanel({ view, showMessages }: { view: DailyView; showMessages: boolean }) {
  const { signups, payments, messages } = view.recent;
  const failed = <p className="px-4 py-3 text-role-body-small text-fg-secondary">Not available.</p>;
  return (
    <Panel id="recent" title="Latest activity">
      <div className="grid gap-4 xl:grid-cols-2">
        <Box title="New signups">
          {signups.kind === "ok" ? <Rows empty="No signups yet." items={signups.value.map((s) => ({ key: s.id, left: userLink(s.id, s.label), right: when(s.createdAt) }))} /> : failed}
        </Box>
        <Box title="Payments">
          {payments.kind === "ok" ? (
            <Rows
              empty="No payments yet."
              items={payments.value.map((p) => ({
                key: p.id,
                left: userLink(p.userId, `${p.currency === "USD" ? "$" : "₹"}${(p.amountMinor / 100).toLocaleString("en-IN")} · ${p.planId.startsWith("vault:") ? "Vault guide" : p.planId} · ${p.status === "created" ? "not finished" : p.status}`),
                right: when(p.createdAt),
              }))}
            />
          ) : failed}
        </Box>
        {showMessages ? (
          <Box title="Contact messages" id="messages">
            {messages.kind === "ok" ? <Rows empty="No messages yet." items={messages.value.map((m) => ({ key: m.id, left: `${m.name} · ${m.subject}`, right: when(m.createdAt) }))} /> : failed}
            <p className="border-t border-hairline px-4 py-2 text-role-caption text-fg-secondary">Read the full text in Supabase, table contact_messages.</p>
          </Box>
        ) : null}
      </div>
    </Panel>
  );
}

const STATE = { ok: "Recording", empty: "Nothing yet", missing: "Not set up", error: "Could not load" } as const;

export function TrackingPanel({ view }: { view: DailyView }) {
  return (
    <Panel id="tracking" title="Is tracking working?" note="When each source last recorded something. A quiet source on a quiet day is normal.">
      <ul className="divide-y divide-hairline rounded-control border border-hairline bg-surface-raised">
        {view.sources.map((s) => (
          <li key={s.name} className="px-4 py-2 text-role-body-small">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">{s.name}</span>
              <span className={s.state === "missing" || s.state === "error" ? "text-danger" : "text-fg-secondary"}>
                {STATE[s.state]}{s.last ? `, last ${when(s.last)}` : ""}
              </span>
            </div>
            {s.state === "missing" && s.fix ? <p className="mt-1 text-fg-secondary">{s.fix}</p> : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
