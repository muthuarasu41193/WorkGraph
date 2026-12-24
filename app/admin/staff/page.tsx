import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import { LoadNotice, PageHeader, SetupNotice } from "@/components/admin/AdminBits";
import { StaffManager } from "@/components/admin/StaffManager";
import { requireStaffPage } from "@/lib/access/require-staff";
import { listStaff } from "@/lib/admin/read-lists";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Staff", robots: { index: false, follow: false } };

export default async function AdminStaffPage() {
  const { user } = await requireStaffPage("founder");
  const result = await listStaff();

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader title="Staff" intro="Add or remove admin and support. Only the founder sees this page. Founders are added by SQL, and the last founder can never be removed." />
        {result.kind === "missing" ? <SetupNotice what="Staff management" /> : null}
        {result.kind === "error" ? <LoadNotice what="staff" /> : null}
        {result.kind === "ok" ? (
          <StaffManager selfId={user.id} members={result.value.map((row) => ({ userId: row.userId, label: row.label, role: row.role }))} />
        ) : null}
      </PageContainer>
    </main>
  );
}
