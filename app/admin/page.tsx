import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/AdminBits";
import { CustomersPanel, GrowthPanel, MoneyPanel, RecentPanel, TrackingPanel } from "@/components/admin/dashboard/Business";
import { Attention, DailyProgress, Scorecard } from "@/components/admin/dashboard/Today";
import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { requireStaffPage } from "@/lib/access/require-staff";
import { PERIODS, parsePeriod, type Period } from "@/lib/admin/period";
import { can } from "@/lib/admin/permissions";
import { loadDaily } from "@/lib/analytics/daily-load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Daily dashboard", robots: { index: false, follow: false } };

const TODAY = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

const SHORT = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const short = (day: string) => SHORT.format(new Date(`${day}T00:00:00Z`));
const span = (days: readonly string[]) => (days.length === 1 ? short(days[0]) : `${short(days[0])} to ${short(days.at(-1)!)}`);
const label = (period: Period) => PERIODS.find((p) => p.key === period.key)?.label.toLowerCase() ?? span(period.days);

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { role } = await requireStaffPage("support");
  const now = new Date();
  const period = parsePeriod(await searchParams, now);
  const view = await loadDaily(period, now);
  // Review queues and message senders are for admins, who can open those pages.
  const full = can(role, "read_audit");

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader title={TODAY.format(now)} intro="How the business is doing. Refresh the page for the latest figures." />
        <p className="mb-6 text-role-body-small">
          <Link href="/admin/analytics" className="text-accent underline-offset-4 hover:underline">Open detailed analytics</Link> for 12-month money, AI cost and margins.
        </p>
        {full ? <Attention view={view} /> : null}
        <PeriodFilter path="/admin" period={period} />
        <Scorecard metrics={view.metrics} label={label(period)} previous={span(period.prevDays)} />
        <DailyProgress rows={view.daily} capped={view.capped} />
        <MoneyPanel view={view} label={label(period)} />
        <GrowthPanel view={view} />
        <CustomersPanel view={view} />
        <RecentPanel view={view} showMessages={full} />
        <TrackingPanel view={view} />
      </PageContainer>
    </main>
  );
}
