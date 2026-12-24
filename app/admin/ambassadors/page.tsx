import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import { AmbassadorDecisions } from "@/components/growth/AmbassadorDecisions";
import { requireStaffPage } from "@/lib/access/require-staff";
import { supabaseAmbassadorStore } from "@/lib/growth/ambassador-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Campus ambassadors", robots: { index: false, follow: false } };

export default async function AdminAmbassadorsPage() {
  await requireStaffPage("admin");
  const rows = await supabaseAmbassadorStore.list().catch(() => []);
  return (
    <main id="main-content">
      <PageContainer width="reading" gap="none" className="space-y-6 py-8">
      <PageHeader
        title="Campus ambassadors"
        description={
          <>
            Approving gives the person a referral link. Sign-ups are only counted; nothing is paid or promised by the app.
          </>
        }
      />
        <AmbassadorDecisions items={rows} />
      </PageContainer>
    </main>
  );
}
