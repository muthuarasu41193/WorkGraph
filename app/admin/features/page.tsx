import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import { LoadNotice, PageHeader, SetupNotice } from "@/components/admin/AdminBits";
import { FeatureEditor } from "@/components/admin/FeatureEditor";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";
import { builtInPlanView, KEYS_IN_CODE, readFeatureRows, readPlanTables } from "@/lib/admin/read-catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Features", robots: { index: false, follow: false } };

export default async function AdminFeaturesPage() {
  const { role } = await requireStaffPage("support");
  const [featureResult, planResult] = await Promise.all([readFeatureRows(), readPlanTables()]);
  const plansMissing = planResult.kind === "missing";
  const planView = planResult.kind === "ok" ? planResult.value : builtInPlanView();
  const catalogRows = featureResult.kind === "ok" ? featureResult.value : [];

  const rows = catalogRows.map((feature) => ({
    key: feature.key,
    name: feature.name,
    enabled: feature.enabled,
    aiCreditCost: feature.aiCreditCost,
    inCode: KEYS_IN_CODE.includes(feature.key),
    inCatalog: true,
  }));
  for (const key of KEYS_IN_CODE) {
    if (!rows.some((row) => row.key === key)) rows.push({ key, name: key, enabled: true, aiCreditCost: 0, inCode: true, inCatalog: false });
  }

  const canEdit = can(role, "write") && featureResult.kind === "ok";
  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader
          title="Features"
          intro="Switch features on or off, set limits for each plan, and register new feature keys."
        />
        {role === "support" ? <p className="mb-4 text-role-body-small text-fg-secondary">Your role is read-only.</p> : null}
        {featureResult.kind === "missing" ? <SetupNotice what="The feature catalog" /> : null}
        {plansMissing ? <SetupNotice what="Editing limits" /> : null}
        {featureResult.kind === "error" ? <LoadNotice what="features" /> : null}
        <FeatureEditor
          features={rows}
          plans={planView.plans.map((plan) => ({ key: plan.key, name: plan.name }))}
          cells={planView.limits.map((row) => ({ planKey: row.planKey, featureKey: row.featureKey, limit: row.limit }))}
          canEdit={canEdit}
          limitsEditable={planResult.kind === "ok"}
        />
      </PageContainer>
    </main>
  );
}
