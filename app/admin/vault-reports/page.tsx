import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import VaultAdminReportsClient from "@/components/vault/VaultAdminReportsClient";
import { ListFilters } from "@/components/admin/ListFilters";
import { requireStaffPage } from "@/lib/access/require-staff";
import { dateBounds, listDates } from "@/lib/admin/period";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { VAULT_REPORT_REASON_LABELS, VAULT_REPORT_STATUS_LABELS } from "@/lib/vault/reports";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vault guide reports",
  robots: { index: false, follow: false },
};

type ReportRow = {
  id: string;
  experience_id: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
};

export default async function AdminVaultReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaffPage("admin");

  const params = await searchParams;
  const dates = listDates(params, new Date());
  const status = Object.keys(VAULT_REPORT_STATUS_LABELS).find((key) => key === params.status);
  const admin = createSupabaseAdminClient();
  let reports: ReportRow[] = [];
  let loadError: string | null = null;

  if (!admin) {
    loadError = "Admin tools are unavailable (missing service role).";
  } else {
    let query = admin
      .from("vault_guide_reports")
      .select("id, experience_id, reason, details, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (status) query = query.eq("status", status);
    const { gte, lt } = dateBounds(dates ?? {});
    if (gte) query = query.gte("created_at", gte);
    if (lt) query = query.lt("created_at", lt);
    const { data, error } = await query;
    if (error) {
      loadError = "Could not load reports.";
    } else {
      reports = (data ?? []) as ReportRow[];
    }
  }

  return (
    <main id="main-content">
      <PageContainer gap="none" className="space-y-6 py-8">
      <PageHeader
        title="Vault guide reports"
        description={
          <>
            Set status to removed to hide a guide from the Vault browse list and prep-pack matches. Purchaser refunds are
            triaged separately and remain manual until Milestone D.
          </>
        }
      />
        <ListFilters path="/admin/vault-reports" dates={dates} status={status} statuses={VAULT_REPORT_STATUS_LABELS} />
        {loadError ? (
          <p className="text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : (
          <VaultAdminReportsClient
            filtered={Boolean(status || dates)}
            // A new filter must reset the list the client holds.
            key={`${status ?? ""}:${dates?.from ?? ""}:${dates?.to ?? ""}`}
            initialReports={reports.map((row) => ({
              ...row,
              reasonLabel:
                VAULT_REPORT_REASON_LABELS[row.reason as keyof typeof VAULT_REPORT_REASON_LABELS] ?? row.reason,
              statusLabel:
                VAULT_REPORT_STATUS_LABELS[row.status as keyof typeof VAULT_REPORT_STATUS_LABELS] ?? row.status,
            }))}
          />
        )}
      </PageContainer>
    </main>
  );
}
