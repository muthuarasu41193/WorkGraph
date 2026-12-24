import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { redirect } from "next/navigation";
import VaultDashboard from "@/components/vault/VaultDashboard";
import { getSessionUser } from "@/lib/auth/session-server";
import { emptyVaultEarningsDashboard } from "@/lib/vault/earnings";
import { getSellerDashboard } from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";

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

  return (
    <PageContainer>
      <VaultDashboard dashboard={dashboard} />
    </PageContainer>
  );
}
