import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { PageHeader, Section, formatDate } from "@/components/admin/AdminBits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { loadSubscriptionOverview, SUBSCRIPTION_SECTION_CAP, type SectionPage } from "@/lib/admin/read-billing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin subscriptions", robots: { index: false, follow: false } };

function Block({ id, title, note, page, children }: { id: string; title: string; note: string; page: SectionPage<unknown>; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-10">
      <h2 id={id} className="text-role-subheading text-fg-primary">{title}</h2>
      <p className="mt-1 max-w-3xl text-role-body-small text-fg-secondary">{note}</p>
      <p className="mt-2 text-role-caption text-fg-secondary">
        {page.total.toLocaleString("en-US")} in total{page.total > page.items.length ? `, showing the first ${SUBSCRIPTION_SECTION_CAP}` : ""}
      </p>
      <div className="mt-2">{children}</div>
    </section>
  );
}

const userLink = (id: string, label: string) => (
  <Link href={`/admin/users/${id}`} className="text-accent underline-offset-4 hover:underline">{label}</Link>
);

export default async function AdminSubscriptionsPage() {
  await requireStaffPage("support");
  const overview = await loadSubscriptionOverview();

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader
          title="Subscriptions"
          intro="Who has access and why, kept apart on purpose. Only paid Passes involve money. Complimentary access, founder access and feature grants are never payments. This page is read-only."
        />

        <Section result={overview.paidPasses} what="Paid Passes">
          {(page) => (
            <Block id="paid-heading" title="Paid Passes" note="Accounts with an active Pass (premium or pro) on their profile. 'No payment on record' means no paid payment row exists, for example a Pass set by hand." page={page}>
              <Table>
                <TableHeader><TableRow><TableHead scope="col">Account</TableHead><TableHead scope="col">Plan</TableHead><TableHead scope="col">Ends</TableHead><TableHead scope="col">Payment</TableHead></TableRow></TableHeader>
                <TableBody>
                  {page.items.map((row) => (
                    <TableRow key={row.userId}>
                      <TableCell>{userLink(row.userId, row.label)}</TableCell>
                      <TableCell>{row.tier === "pro" ? "Pro (profile flag)" : "Pass"}</TableCell>
                      <TableCell>{row.expiresAt ? formatDate(row.expiresAt) : "No end date"}</TableCell>
                      <TableCell>{row.hasPaidPayment ? "Paid" : "No payment on record"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {page.items.length === 0 ? <p className="mt-2 text-role-body text-fg-secondary">None.</p> : null}
            </Block>
          )}
        </Section>

        <Section result={overview.complimentary} what="Complimentary access">
          {(page) => (
            <Block id="comp-heading" title="Complimentary access" note="Pass access given by staff as an access grant. No payment exists for these." page={page}>
              <GrantTable page={page} />
            </Block>
          )}
        </Section>

        <Section result={overview.founders} what="Founders">
          {(page) => (
            <Block id="founder-heading" title="Founders" note="Founder accounts are never limited. They are not Passes and involve no payment." page={page}>
              <ul className="list-disc ps-5 text-role-body-small">
                {page.items.map((row) => <li key={row.userId}>{userLink(row.userId, row.label)}</li>)}
              </ul>
              {page.items.length === 0 ? <p className="text-role-body text-fg-secondary">None.</p> : null}
            </Block>
          )}
        </Section>

        <Section result={overview.featureGrants} what="Manual feature grants">
          {(page) => (
            <Block id="feature-heading" title="Manual feature grants" note="Single features switched on by staff for one account. Not a Pass and not a payment." page={page}>
              <GrantTable page={page} />
            </Block>
          )}
        </Section>
      </PageContainer>
    </main>
  );
}

function GrantTable({ page }: { page: SectionPage<import("@/lib/admin/read-billing").GrantItem> }) {
  return (
    <>
      <Table>
        <TableHeader><TableRow><TableHead scope="col">Account</TableHead><TableHead scope="col">Grant</TableHead><TableHead scope="col">Ends</TableHead><TableHead scope="col">Reason</TableHead></TableRow></TableHeader>
        <TableBody>
          {page.items.map((row) => (
            <TableRow key={row.grantId}>
              <TableCell>{userLink(row.userId, row.label)}</TableCell>
              <TableCell>{row.scopeKey}</TableCell>
              <TableCell>{row.expiresAt ? formatDate(row.expiresAt) : "No end date"}</TableCell>
              <TableCell>{row.reason ?? "-"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {page.items.length === 0 ? <p className="mt-2 text-role-body text-fg-secondary">None.</p> : null}
    </>
  );
}
