import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/AdminBits";
import { CustomersPanel, GrowthPanel, MoneyPanel, RecentPanel, TrackingPanel } from "@/components/admin/dashboard/Business";
import { Attention, Scorecard } from "@/components/admin/dashboard/Today";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";
import { loadDaily } from "@/lib/analytics/daily-load";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Daily dashboard", robots: { index: false, follow: false } };

const TODAY = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

export default async function AdminDashboardPage() {
  const { role } = await requireStaffPage("support");
  const view = await loadDaily();
  // Review queues and message senders are for admins, who can open those pages.
  const full = can(role, "read_audit");

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader title={TODAY.format(new Date())} intro="How the business is doing. Refresh the page for the latest figures." />
        <p className="mb-6 text-role-body-small">
          <Link href="/admin/analytics" className="text-accent underline-offset-4 hover:underline">Open detailed analytics</Link> for 12-month money, AI cost and margins.
        </p>
        {full ? <Attention view={view} /> : null}
        <Scorecard metrics={view.metrics} />
        <MoneyPanel view={view} />
        <GrowthPanel view={view} />
        <CustomersPanel view={view} />
        <RecentPanel view={view} showMessages={full} />
        <TrackingPanel view={view} />
      </PageContainer>
    </main>
  );
}
