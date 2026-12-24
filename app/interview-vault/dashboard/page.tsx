import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { redirect } from "next/navigation";
import VaultDashboard from "@/components/vault/VaultDashboard";
import { getSessionUser } from "@/lib/auth/session-server";
import { emptyVaultEarningsDashboard } from "@/lib/vault/earnings";
import { getSellerDashboard } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { logRouteError } from "@/lib/security/log";
import { payoutRules, payoutsEnabled } from "@/lib/vault/payouts";
import { loadPayoutDetails, loadSellerEarnings } from "@/lib/vault/payouts-store";
import { loadSellerProfile } from "@/lib/vault/seller-profile-store";

export const dynamic = "force-dynamic";

export default async function VaultDashboardPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/interview-vault/dashboard");
  }

  if (!supabaseConfigured()) {
    return (
      <PageContainer>
        <PageHeader
          title="Seller Dashboard"
          description="Interview Vault requires Supabase. Configure your environment to use the seller dashboard."
        />
      </PageContainer>
    );
  }

  let dashboard: Awaited<ReturnType<typeof getSellerDashboard>>;
  try {
    dashboard = await getSellerDashboard(user.id);
  } catch {
    dashboard = emptyVaultEarningsDashboard();
  }

  const payoutsOpen = payoutsEnabled();
  const admin = createSupabaseAdminClient();
  const failed = (error: unknown) => {
    logRouteError("vault/seller-payouts", error);
    return null;
  };
  // Server-only reads, always for the signed-in seller.
  const earnings = admin ? await loadSellerEarnings(admin, user.id).catch(failed) : null;
  const saved = payoutsOpen && admin ? await loadPayoutDetails(admin, user.id).catch(failed) : null;

  const sellerPage = admin ? await loadSellerProfile(admin, user.id).catch(failed) : null;

  return (
    <PageContainer>
      <VaultDashboard
        dashboard={dashboard}
        earnings={earnings}
        payoutsOpen={payoutsOpen}
        payoutForm={saved?.ready ? { details: saved.details, rules: payoutRules() } : null}
        sellerPage={sellerPage?.ready ? { profile: sellerPage.profile } : null}
      />
    </PageContainer>
  );
}
