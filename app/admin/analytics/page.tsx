import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AnalyticsChart } from "@/components/admin/AnalyticsChart";
import { LoadNotice, PageHeader, SetupNotice, Stat } from "@/components/admin/AdminBits";
import { AssumptionsForm } from "@/components/admin/AssumptionsForm";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";
import type { Result } from "@/lib/admin/store";
import { loadAnalytics } from "@/lib/analytics/load";
import { inrToUsd, paiseToInr, type CashPoint } from "@/lib/analytics/compute";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business analytics", robots: { index: false, follow: false } };

const usd = (n: number, digits = 2) => `$${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
const inr = (paise: number) => `₹${paiseToInr(paise).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const int = (n: number | null) => (n === null ? "Not set up" : n.toLocaleString("en-US"));
const GROUP_LABEL: Record<string, string> = { founder: "Founder", paid: "Paid Pass", complimentary: "Complimentary", expired: "Expired Pass", free: "Free", unknown: "Not classified" };

/** Renders a section result: content, the setup notice or the load error. */
function Block<T>({ result, what, children }: { result: Result<T>; what: string; children: (value: T) => ReactNode }) {
  if (result.kind === "missing") return <SetupNotice what={what} />;
  if (result.kind === "error") return <LoadNotice what={what} />;
  return <>{children(result.value)}</>;
}

function CappedNote({ capped, rows }: { capped: boolean; rows: string }) {
  return capped ? <p className="mb-2 text-role-caption text-fg-secondary">Large table: only the newest {rows} rows were read, so older figures may be low.</p> : null;
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-10">
      <h2 id={id} className="mb-1 text-role-title text-fg-primary">{title}</h2>
      {intro ? <p className="mb-3 max-w-3xl text-role-body-small text-fg-secondary">{intro}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

function DataTable({ summary, head, children }: { summary: string; head: string[]; children: ReactNode }) {
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-role-body-small text-accent">{summary}</summary>
      <div className="mt-2 max-h-96 overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>{head.map((h) => <TableHead key={h} scope="col">{h}</TableHead>)}</TableRow>
          </TableHeader>
          <TableBody>{children}</TableBody>
        </Table>
      </div>
    </details>
  );
}

function CashRows({ points, rate }: { points: CashPoint[]; rate: number }) {
  return (
    <>
      {[...points].reverse().map((p) => (
        <TableRow key={p.period}>
          <TableCell>{p.period}</TableCell>
          <TableCell>{inr(p.grossPaise)}</TableCell>
          <TableCell>{inr(p.refundPaise)}</TableCell>
          <TableCell>{inr(p.netPaise)}</TableCell>
          <TableCell>{usd(inrToUsd(paiseToInr(p.netPaise), rate))} (estimate)</TableCell>
          <TableCell>{p.count}</TableCell>
        </TableRow>
      ))}
    </>
  );
}

export default async function AdminAnalyticsPage() {
  const { role } = await requireStaffPage("support");
  const view = await loadAnalytics();
  const a = view.assumptions;
  const rate = a.values.usdInrRate;
  const canExport = can(role, "export");

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader
          title="Business analytics"
          intro="WorkGraph sells one-time Passes, so there is no MRR, ARR or churn here. Look at cash, active Passes and repeat purchases instead. Anything marked estimate rests on the assumptions below. No resumes, documents or prompts are read."
        />
        {canExport ? (
          <form method="post" action="/api/admin/analytics/export" className="mb-6">
            <button type="submit" className="rounded-control border border-hairline px-4 py-2 text-role-body-small hover:border-ink">Download aggregate CSV</button>
            <span className="ml-3 text-role-caption text-fg-secondary">Totals only. No people, no emails. Each download is logged.</span>
          </form>
        ) : null}

        <Section id="assumptions" title="Cost assumptions" intro="Used for every estimate: the payment fee, and the rate that turns rupees into dollars. Only the founder can change them.">
          {a.source === "defaults" ? (
            <p role="status" className="mb-3 rounded-control border border-hairline bg-surface-sunken p-3 text-role-body-small">
              {a.reason === "error"
                ? "The saved assumptions could not be read, so the built-in defaults are in use."
                : "Built-in defaults are in use until the SQL bundle (supabase/founder-panel-run-now.sql) is run. Saving is refused until then."}
            </p>
          ) : null}
          {role === "founder" ? (
            <AssumptionsForm values={a.values} />
          ) : (
            <dl className="grid gap-3 text-role-body-small sm:grid-cols-3">
              <div><dt className="text-fg-secondary">Payment fee</dt><dd>{a.values.paymentFeePercent}%</dd></div>
              <div><dt className="text-fg-secondary">Fixed fee per payment</dt><dd>₹{a.values.paymentFixedFeeInr}</dd></div>
              <div><dt className="text-fg-secondary">Rupees per US dollar</dt><dd>{a.values.usdInrRate}</dd></div>
            </dl>
          )}
        </Section>

        <Section id="cash" title="Cash and refunds" intro={`Money from paid payments only, in rupees. Dollar figures are an estimate at ${rate} rupees per dollar.`}>
          <Block result={view.cash} what="Payments">
            {(cash) => (
              <>
                {cash.refundColumnsMissing ? <SetupNotice what="Refund details" /> : null}
                <CappedNote capped={cash.capped} rows="5,000 payment" />
                <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat label="Cash, last 30 days" value={inr(cash.last30.grossPaise)} note={`${usd(inrToUsd(paiseToInr(cash.last30.grossPaise), rate))} (estimate)`} />
                  <Stat label="Refunds, last 30 days" value={inr(cash.last30.refundPaise)} note="Recorded from the payment provider" />
                  <Stat label="Net cash, last 12 months" value={inr(cash.last365.netPaise)} note={`${usd(inrToUsd(paiseToInr(cash.last365.netPaise), rate))} (estimate)`} />
                  <Stat label="Repeat purchase rate" value={cash.repeat.rate === null ? "No buyers yet" : `${cash.repeat.rate}%`} note={`${cash.repeat.repeaters} of ${cash.repeat.buyers} Pass buyers, 12 months`} />
                </div>
                <h3 className="mb-1 text-role-body font-medium">By month, last 12 months</h3>
                <AnalyticsChart
                  data={cash.byMonth.map((p) => ({ label: p.period, value: paiseToInr(p.netPaise) }))}
                  valueLabel="Net cash (INR)"
                  summary={`Net cash by month in rupees. Latest month ${cash.byMonth.at(-1)?.period}: ${inr(cash.byMonth.at(-1)?.netPaise ?? 0)}.`}
                />
                <DataTable summary="Show monthly table" head={["Month", "Cash", "Refunds", "Net", "Net in USD", "Payments"]}>
                  <CashRows points={cash.byMonth} rate={rate} />
                </DataTable>
                <h3 className="mb-1 mt-6 text-role-body font-medium">By day, last 90 days</h3>
                <AnalyticsChart
                  data={cash.byDay.map((p) => ({ label: p.period.slice(5), value: paiseToInr(p.netPaise) }))}
                  valueLabel="Net cash (INR)"
                  summary={`Net cash by day in rupees over 90 days. Total ${inr(cash.byDay.reduce((n, p) => n + p.netPaise, 0))}.`}
                />
                <DataTable summary="Show daily table" head={["Day", "Cash", "Refunds", "Net", "Net in USD", "Payments"]}>
                  <CashRows points={cash.byDay} rate={rate} />
                </DataTable>
              </>
            )}
          </Block>
        </Section>

        <Section id="passes" title="Active Passes" intro="Paid means bought with a payment. Set by hand means a paid tier with no payment. Staff accounts are not counted.">
          <Block result={view.passes} what="Pass counts">
            {(p) => (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Paid Passes" value={int(p.paid)} />
                <Stat label="Set by hand" value={int(p.manual)} note="No payment on record" />
                <Stat label="Complimentary" value={int(p.complimentary)} />
                <Stat label="Founders" value={int(p.founders)} />
                <Stat label="Passes ending in 7 days" value={int(p.expiring7)} note="Paid Passes with an expiry date" />
              </div>
            )}
          </Block>
        </Section>

        <Section id="signups" title="Signups" intro="From the account creation date on profiles.">
          <Block result={view.signups} what="Signups">
            {(s) => (
              <>
                <CappedNote capped={s.capped} rows="5,000 signup" />
                <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat label="Last 7 days" value={int(s.last7)} />
                  <Stat label="Last 30 days" value={int(s.last30)} />
                  <Stat label="Last 90 days" value={int(s.last90)} />
                  <Stat label="All time" value={int(s.total)} />
                </div>
                <AnalyticsChart data={s.byDay.map((d) => ({ label: d.period.slice(5), value: d.count }))} valueLabel="Signups" summary={`Signups per day over 90 days. ${s.last90} in total.`} />
                <DataTable summary="Show daily table" head={["Day", "Signups"]}>
                  {[...s.byDay].reverse().map((d) => <TableRow key={d.period}><TableCell>{d.period}</TableCell><TableCell>{d.count}</TableCell></TableRow>)}
                </DataTable>
              </>
            )}
          </Block>
        </Section>

        <Section id="funnel" title="Activation funnel" intro="Distinct people who did each step in the last 30 days. Steps are not forced in order, so a later step can be higher than an earlier one.">
          <Block result={view.funnel} what="Product events">
            {(f) => (
              <>
                <CappedNote capped={f.capped} rows="10,000 event" />
                <AnalyticsChart layout="vertical" height={260} data={f.steps.map((s) => ({ label: s.stage, value: s.users }))} valueLabel="People" summary={`Funnel: ${f.steps.map((s) => `${s.stage} ${s.users}`).join(", ")}.`} />
                <DataTable summary="Show funnel table" head={["Step", "People", "Share of signups"]}>
                  {f.steps.map((s) => <TableRow key={s.event}><TableCell>{s.stage}</TableCell><TableCell>{s.users}</TableCell><TableCell>{s.percentOfFirst === null ? "-" : `${s.percentOfFirst}%`}</TableCell></TableRow>)}
                </DataTable>
              </>
            )}
          </Block>
        </Section>

        <Section id="active" title="Active users and feature adoption" intro="Active means any recorded activity in feature usage, AI usage or product events by a signed-in person.">
          <Block result={view.active} what="Activity">
            {(act) => (
              <>
                {act.unavailable.length ? <p className="mb-2 text-role-caption text-fg-secondary">Not counted yet: {act.unavailable.join(", ")}.</p> : null}
                <CappedNote capped={act.capped} rows="10,000 activity" />
                <div className="mb-4 grid gap-4 sm:grid-cols-3">
                  <Stat label="Active, last 1 day" value={int(act.users.d1)} />
                  <Stat label="Active, last 7 days" value={int(act.users.d7)} />
                  <Stat label="Active, last 30 days" value={int(act.users.d30)} />
                </div>
              </>
            )}
          </Block>
          <Block result={view.adoption} what="Feature usage">
            {(ad) => (
              <>
                <AnalyticsChart layout="vertical" height={Math.max(160, ad.rows.length * 40)} data={ad.rows.map((r) => ({ label: r.feature, value: r.users }))} valueLabel="People" summary={`People using each feature in 30 days: ${ad.rows.map((r) => `${r.feature} ${r.users}`).join(", ") || "none"}.`} />
                <DataTable summary="Show adoption table" head={["Feature", "People", "Uses", "Uses per person", "Share of active users"]}>
                  {ad.rows.map((r) => <TableRow key={r.feature}><TableCell>{r.feature}</TableCell><TableCell>{r.users}</TableCell><TableCell>{r.uses}</TableCell><TableCell>{r.usesPerUser}</TableCell><TableCell>{r.percentOfActive === null ? "-" : `${r.percentOfActive}%`}</TableCell></TableRow>)}
                </DataTable>
              </>
            )}
          </Block>
        </Section>

        <Section id="ai" title="AI cost" intro="Estimates from token counts and the prices in ai_pricing, last 90 days. Failed requests are counted but cost nothing unless the provider billed them.">
          <Block result={view.ai} what="AI usage">
            {(ai) => (
              <>
                <CappedNote capped={ai.capped} rows="10,000 AI call" />
                <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat label="AI cost, 90 days" value={usd(ai.summary.totalCostUsd, 4)} note="Estimate" />
                  <Stat label="AI calls" value={ai.summary.calls.toLocaleString("en-US")} note={`${ai.summary.estimatedCalls} with estimated token counts`} />
                  <Stat label="Failed requests" value={ai.summary.failed.toLocaleString("en-US")} note={ai.summary.failureRate === null ? undefined : `${ai.summary.failureRate}% of calls`} />
                  <Stat label="Budget this month" value={ai.budget ? `${ai.budget.percentOfBudget}%` : "Not set up"} note={ai.budget ? `of ${usd(ai.budget.budgetUsd)} (estimate)` : undefined} />
                </div>
                <h3 className="mb-1 text-role-body font-medium">By feature</h3>
                <AnalyticsChart layout="vertical" height={Math.max(160, ai.summary.byFeature.length * 40)} data={ai.summary.byFeature.map((f) => ({ label: f.feature, value: Math.round(f.costUsd * 10000) / 10000 }))} valueLabel="Estimated cost (USD)" summary={`Estimated AI cost by feature: ${ai.summary.byFeature.map((f) => `${f.feature} ${usd(f.costUsd, 4)}`).join(", ") || "none"}.`} />
                <DataTable summary="Show cost by feature" head={["Feature", "Calls", "Failed", "Cost (estimate)"]}>
                  {ai.summary.byFeature.map((f) => <TableRow key={f.feature}><TableCell>{f.feature}</TableCell><TableCell>{f.calls}</TableCell><TableCell>{f.failed}</TableCell><TableCell>{usd(f.costUsd, 4)}</TableCell></TableRow>)}
                </DataTable>
                <h3 className="mb-1 mt-6 text-role-body font-medium">By plan state</h3>
                <p className="mb-2 text-role-caption text-fg-secondary">Plan state is today&apos;s state, grouped for the {ai.groupedUsers} of {ai.totalUsers} users with the highest cost.</p>
                <Table>
                  <TableHeader><TableRow><TableHead scope="col">Plan state</TableHead><TableHead scope="col">People</TableHead><TableHead scope="col">Cost (estimate)</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {ai.byGroup.map((g) => <TableRow key={g.group}><TableCell>{GROUP_LABEL[g.group]}</TableCell><TableCell>{g.users}</TableCell><TableCell>{usd(g.costUsd, 4)}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
                <h3 className="mb-1 mt-6 text-role-body font-medium">Heaviest users</h3>
                <p className="mb-2 text-role-caption text-fg-secondary">Short id and the part of the email before the @, for staff only. Open Users to find the account.</p>
                <Table>
                  <TableHeader><TableRow><TableHead scope="col">Short id</TableHead><TableHead scope="col">Email prefix</TableHead><TableHead scope="col">Plan state</TableHead><TableHead scope="col">Calls</TableHead><TableHead scope="col">Failed</TableHead><TableHead scope="col">Cost (estimate)</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {ai.heavy.map((u) => <TableRow key={u.shortId + u.calls}><TableCell>{u.shortId}</TableCell><TableCell>{u.emailPrefix ?? "-"}</TableCell><TableCell>{GROUP_LABEL[u.group]}</TableCell><TableCell>{u.calls}</TableCell><TableCell>{u.failed}</TableCell><TableCell>{usd(u.costUsd, 4)}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
                <h3 className="mb-1 mt-6 text-role-body font-medium">Failed requests by reason</h3>
                <Table>
                  <TableHeader><TableRow><TableHead scope="col">Error code</TableHead><TableHead scope="col">Count</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {ai.summary.failures.map((f) => <TableRow key={f.errorCode}><TableCell>{f.errorCode}</TableCell><TableCell>{f.count}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
                {ai.summary.failures.length === 0 ? <p className="mt-2 text-role-body-small text-fg-secondary">No failed AI requests in this window.</p> : null}
                <h3 className="mb-1 mt-6 text-role-body font-medium">Paying users whose AI cost is above what they paid</h3>
                <p className="mb-2 text-role-body-small">{ai.overspend.count} users, {usd(ai.overspend.totalExcessUsd)} above what they paid in total (estimate). AI cost: last 90 days. Paid: net of refunds, last 90 days.</p>
                <Table>
                  <TableHeader><TableRow><TableHead scope="col">Short id</TableHead><TableHead scope="col">Email prefix</TableHead><TableHead scope="col">Paid</TableHead><TableHead scope="col">AI cost (estimate)</TableHead><TableHead scope="col">Above paid</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {ai.overspend.list.map((u) => <TableRow key={u.shortId}><TableCell>{u.shortId}</TableCell><TableCell>{u.emailPrefix ?? "-"}</TableCell><TableCell>{usd(u.paidUsd)}</TableCell><TableCell>{usd(u.aiCostUsd, 4)}</TableCell><TableCell>{usd(u.excessUsd, 4)}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
              </>
            )}
          </Block>
        </Section>

        <Section id="margin" title="Estimated gross margin per Pass type" intro="Average price, minus the assumed payment fee, minus the average AI cost of the people who bought that Pass (last 90 days). Estimate only. It leaves out hosting, support and tax.">
          <Block result={view.margin} what="Margins">
            {(m) => (
              <>
                {!m.aiIncluded ? <p className="mb-2 text-role-caption text-fg-secondary">AI cost is not counted yet (the AI tables are missing), so margins look higher than they are.</p> : null}
                <Table>
                  <TableHeader><TableRow><TableHead scope="col">Pass</TableHead><TableHead scope="col">Buyers</TableHead><TableHead scope="col">Average price</TableHead><TableHead scope="col">Payment fee</TableHead><TableHead scope="col">AI cost per buyer</TableHead><TableHead scope="col">Margin (estimate)</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {m.rows.map((r) => <TableRow key={r.planId}><TableCell>{r.planId}</TableCell><TableCell>{r.buyers}</TableCell><TableCell>{usd(r.avgPriceUsd)}</TableCell><TableCell>{usd(r.feeUsd)}</TableCell><TableCell>{usd(r.avgAiCostUsd, 4)}</TableCell><TableCell>{usd(r.marginUsd)}{r.marginPercent === null ? "" : ` (${r.marginPercent}%)`}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
                {m.rows.length === 0 ? <p className="mt-2 text-role-body-small text-fg-secondary">No Pass payments in this window.</p> : null}
              </>
            )}
          </Block>
        </Section>
      </PageContainer>
    </main>
  );
}
