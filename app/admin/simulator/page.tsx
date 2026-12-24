import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/AdminBits";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { simulateAccess, type Simulation } from "@/lib/admin/simulate";
import { supabaseAdminStore } from "@/lib/admin/store-supabase";
import { PAID_FEATURES } from "@/lib/subscription/features";
import { formFieldClasses } from "@/lib/form-field-styles";
import { cn } from "@/lib/utils";
import { formatDate } from "@/components/admin/AdminBits";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Permission simulator", robots: { index: false, follow: false } };

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

function Result({ sim, feature }: { sim: Simulation; feature: string }) {
  const { decision, inputs, subscription } = sim;
  return (
    <section aria-labelledby="sim-result" className="mt-8 space-y-6">
      <div>
        <h2 id="sim-result" className="text-role-title text-fg-primary">
          {decision.allowed ? "Allowed" : "Denied"}: {feature}
        </h2>
        <p className="text-role-body text-fg-secondary">
          Reason: <strong>{decision.reason}</strong>. Tier used: {decision.tier}.{" "}
          {decision.limit < 0 ? "Unlimited." : `${decision.used} of ${decision.limit} used, ${sim.remaining} left.`}
        </p>
      </div>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {([
          ["Staff role", sim.rolesReadable ? sim.staffRole ?? "none" : "could not be read"],
          ["Plan", subscription ? `${subscription.tier}${subscription.isActive ? " (active)" : " (not active)"}` : "-"],
          ["Plan ends", subscription?.expiresAt ? formatDate(subscription.expiresAt.toISOString()) : "-"],
          ["Suspended", inputs.suspended ? "Yes" : "No"],
          ["Feature switched on", inputs.featureEnabled ? "Yes" : "No"],
          ["Active grants and blocks", String(inputs.grants.filter((g) => !g.revokedAt && (!g.expiresAt || g.expiresAt > inputs.now)).length)],
        ] as const).map(([term, value]) => (
          <div key={term}><dt className="text-role-caption text-fg-secondary">{term}</dt><dd className="text-role-body text-fg-primary">{value}</dd></div>
        ))}
      </dl>
      <div>
        <h3 className="mb-2 text-role-body font-medium text-fg-primary">Decision trace</h3>
        <Table>
          <TableHeader><TableRow><TableHead scope="col">Rule</TableHead><TableHead scope="col">Outcome</TableHead><TableHead scope="col">Detail</TableHead></TableRow></TableHeader>
          <TableBody>
            {decision.trace.map((step, index) => (
              <TableRow key={`${step.rule}-${index}`}><TableCell>{step.rule}</TableCell><TableCell>{step.outcome}</TableCell><TableCell>{step.detail}</TableCell></TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

export default async function AdminSimulatorPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireStaffPage("support");
  const params = await searchParams;
  const who = first(params.user);
  const feature = first(params.feature) || PAID_FEATURES[0];

  let sim: Simulation | null = null;
  let message: string | null = null;
  if (who) {
    const found = await supabaseAdminStore.findUserId(who);
    if (found.kind === "ok" && found.value) sim = await simulateAccess(found.value, feature);
    else message = found.kind === "error" ? "Could not look up that user." : "No single user matches that email or id.";
  }

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader title="Permission simulator" intro="Pick a user and a feature. This runs the same decision as the product and shows every rule it checked. It changes nothing and does not record a use." />
        <form method="get" action="/admin/simulator" role="search" aria-label="Simulate access" className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-64 flex-1 flex-col gap-1">
            <label htmlFor="s-user" className="text-role-caption text-fg-secondary">User email or id</label>
            <input id="s-user" name="user" defaultValue={who} maxLength={254} required className={formFieldClasses} />
          </div>
          <div className="flex min-w-48 flex-col gap-1">
            <label htmlFor="s-feature" className="text-role-caption text-fg-secondary">Feature</label>
            <select id="s-feature" name="feature" defaultValue={feature} className={cn(formFieldClasses, "h-10")}>
              {PAID_FEATURES.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          </div>
          <Button type="submit">Simulate</Button>
        </form>
        {message ? <p role="status" className="mt-4 text-role-body text-danger">{message}</p> : null}
        {sim ? <Result sim={sim} feature={feature} /> : null}
      </PageContainer>
    </main>
  );
}
