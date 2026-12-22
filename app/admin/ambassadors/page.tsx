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
    <main id="main-content" className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">Campus ambassadors</h1>
        <p className="text-sm text-muted-foreground">
          Approving gives the person a referral link. Sign-ups are only counted; nothing is paid or promised by the app.
        </p>
      </header>
      <AmbassadorDecisions items={rows} />
    </main>
  );
}
