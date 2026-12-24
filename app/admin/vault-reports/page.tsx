import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import VaultAdminReportsClient from "@/components/vault/VaultAdminReportsClient";
import { requireStaffPage } from "@/lib/access/require-staff";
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

export default async function AdminVaultReportsPage() {
  await requireStaffPage("admin");

  const admin = createSupabaseAdminClient();
  let reports: ReportRow[] = [];
  let loadError: string | null = null;

  if (!admin) {
    loadError = "Admin tools are unavailable (missing service role).";
  } else {
    const { data, error } = await admin
      .from("vault_guide_reports")
      .select("id, experience_id, reason, details, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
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
        {loadError ? (
          <p className="text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : (
          <VaultAdminReportsClient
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
