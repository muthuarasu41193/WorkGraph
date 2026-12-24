import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import { LoadNotice, PageHeader, SetupNotice } from "@/components/admin/AdminBits";
import { PlanEditor } from "@/components/admin/PlanEditor";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";
import { builtInPlanView, readPlanTables } from "@/lib/admin/read-catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Plans", robots: { index: false, follow: false } };

export default async function AdminPlansPage() {
  const { role } = await requireStaffPage("support");
  const result = await readPlanTables();
  const missing = result.kind === "missing";
  const plans = result.kind === "ok" ? result.value.plans : missing ? builtInPlanView().plans : [];
  const canEdit = can(role, "write") && result.kind === "ok";

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader
          title="Plans"
          intro="Prices, lengths and visibility of each plan. Checkout always takes the plan and price from here on the server. Editing a plan never shortens a Pass someone has already paid for. Prices are in rupees before GST; checkout adds 18% GST on top."
        />
        {role === "support" ? <p className="mb-4 text-role-body-small text-fg-secondary">Your role is read-only.</p> : null}
        {missing ? <SetupNotice what="Editing plans" /> : null}
        {missing ? <p className="mb-4 text-role-body-small text-fg-secondary">Until then the site uses the values built into the code, shown below.</p> : null}
        {result.kind === "error" ? <LoadNotice what="plans" /> : null}
        <PlanEditor
          canEdit={canEdit}
          plans={plans.map((plan) => ({
            key: plan.key,
            name: plan.name,
            description: plan.description,
            tier: plan.tier,
            priceInr: plan.priceInr,
            durationDays: plan.durationDays,
            visible: plan.visible,
            active: plan.active,
            sort: plan.sort,
          }))}
        />
      </PageContainer>
    </main>
  );
}
