import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader, SetupNotice, Stat } from "@/components/admin/AdminBits";
import { requireStaffPage } from "@/lib/access/require-staff";
import { loadOverview } from "@/lib/admin/read-overview";
import { formatInr } from "@/lib/billing/inr";
import type { Result } from "@/lib/admin/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin overview", robots: { index: false, follow: false } };

function show(result: Result<number>): string {
  return result.kind === "ok" ? result.value.toLocaleString("en-US") : result.kind === "missing" ? "Not set up" : "Unavailable";
}

export default async function AdminOverviewPage() {
  await requireStaffPage("support");
  const overview = await loadOverview();
  const needsSetup = overview.complimentary.kind === "missing";
  const cash = overview.cash;

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader title="Overview" intro="Counts only. Nothing here shows resumes, documents or prompts." />
        {needsSetup ? <SetupNotice what="Complimentary access counts" /> : null}

        <section aria-labelledby="people-heading" className="mb-8">
          <h2 id="people-heading" className="mb-3 text-role-title text-fg-primary">People</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Stat label="Users" value={show(overview.users)} />
            <Stat label="Signups, last 7 days" value={show(overview.signups7)} />
            <Stat label="Signups, last 30 days" value={show(overview.signups30)} />
          </div>
        </section>

        <section aria-labelledby="access-heading" className="mb-8">
          <h2 id="access-heading" className="mb-3 text-role-title text-fg-primary">Active Passes</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Stat label="Paid Passes" value={show(overview.paidPasses)} note="Bought with a payment" />
            <Stat label="Complimentary" value={show(overview.complimentary)} note="Granted by staff, no payment" />
          </div>
        </section>

        <p className="mb-8 text-role-body-small">
          <Link href="/admin/analytics" className="text-accent underline-offset-4 hover:underline">
            Open business analytics
          </Link>{" "}
          for cash by day and month, the activation funnel, AI cost, and estimated margins.
        </p>

        <section aria-labelledby="money-heading">
          <h2 id="money-heading" className="mb-3 text-role-title text-fg-primary">Money</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Stat
              label="Cash collected, 30 days"
              value={cash.kind === "ok" ? formatInr(cash.value.paise30 / 100) : "Unavailable"}
              note="From paid payments"
            />
            <Stat
              label="Cash collected, all time"
              value={cash.kind === "ok" ? formatInr(cash.value.paiseAll / 100) : "Unavailable"}
              note={cash.kind === "ok" && cash.value.capped ? "Latest 5,000 payments only" : "From paid payments"}
            />
            <Stat
              label="AI cost this month"
              value={overview.ai ? `$${overview.ai.monthSpendUsd.toFixed(2)}` : "Not set up"}
              note={overview.ai ? `${overview.ai.percentOfBudget}% of the $${overview.ai.budgetUsd.toFixed(2)} budget (estimate)` : "Needs the AI tables from the SQL bundle"}
            />
          </div>
        </section>
      </PageContainer>
    </main>
  );
}
