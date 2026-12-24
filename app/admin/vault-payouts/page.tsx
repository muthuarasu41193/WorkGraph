import type { Metadata } from "next";

import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import VaultAdminPayouts from "@/components/vault/VaultAdminPayouts";
import { requireStaffPage } from "@/lib/access/require-staff";
import { formatInr } from "@/lib/billing/inr";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { payoutsEnabled, VAULT_PAYOUT_MIN_INR } from "@/lib/vault/payouts";
import { loadPayoutQueue, type PayoutQueue } from "@/lib/vault/payouts-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vault payouts",
  robots: { index: false, follow: false },
};

export default async function AdminVaultPayoutsPage() {
  await requireStaffPage("admin");

  const open = payoutsEnabled();
  const admin = createSupabaseAdminClient();
  let queue: PayoutQueue | null = null;
  if (open && admin) queue = await loadPayoutQueue(admin).catch(() => null);

  let notice: string | null = null;
  if (!open) notice = "Payouts are off. Set VAULT_PAYOUTS_ENABLED to true to use this page.";
  else if (!queue) notice = "Sales could not be loaded. Reload the page.";
  else if (!queue.ready) notice = "Run supabase/vault-page-run-now.sql before recording payouts.";

  return (
    <main id="main-content">
      <PageContainer gap="none" className="space-y-6 py-8">
        <PageHeader
          title="Vault payouts"
          description={`Pay the seller yourself by UPI or bank transfer, then record it here. This page moves no money. Payouts start at ${formatInr(VAULT_PAYOUT_MIN_INR)} ready.`}
        />
        {notice ? (
          <p className="text-role-body text-fg-secondary" role="status">
            {notice}
          </p>
        ) : null}
        {queue?.ready ? <VaultAdminPayouts queue={queue} /> : null}
      </PageContainer>
    </main>
  );
}
