import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

import { PlanBadge, RoleBadge, Section, formatDate } from "@/components/admin/AdminBits";
import { UserActionsPanel, type ActiveGrant } from "@/components/admin/UserActionsPanel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";
import { loadUserDetail, type GrantView } from "@/lib/admin/read-user-detail";
import { formatPaymentAmount } from "@/lib/billing/inr";
import { uuidSchema } from "@/lib/validation/primitives";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin user", robots: { index: false, follow: false } };

function grantLabel(grant: GrantView): string {
  const what = grant.scopeType === "plan" ? "Complimentary Pass" : grant.scopeKey;
  const end = grant.expiresAt ? `until ${formatDate(grant.expiresAt)}` : "no end date";
  return `${grant.kind === "deny" ? "Block" : "Allow"}: ${what} (${end})`;
}

function isActive(grant: GrantView, now: Date): boolean {
  return !grant.revokedAt && (!grant.expiresAt || new Date(grant.expiresAt) > now);
}

function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([term, value]) => (
        <div key={term}>
          <dt className="text-role-caption text-fg-secondary">{term}</dt>
          <dd className="text-role-body text-fg-primary break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="mb-3 text-role-title text-fg-primary">{children}</h2>;
}

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { role } = await requireStaffPage("support");
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const now = new Date();
  const detail = await loadUserDetail(id, now);
  const profile = detail.profile.kind === "ok" ? detail.profile.value : null;
  const auth = detail.auth.kind === "ok" ? detail.auth.value : null;
  if (!profile && !auth) notFound();

  const grants = detail.grants.kind === "ok" ? detail.grants.value : [];
  const active: ActiveGrant[] = grants.filter((g) => isActive(g, now)).map((g) => ({ id: g.id, label: grantLabel(g), expiresAt: g.expiresAt }));
  const suspended = detail.suspended.kind === "ok" && detail.suspended.value.suspended;

  return (
    <main id="main-content">
      <PageContainer gap="none" className="space-y-10 py-8">
        <header className="space-y-1">
          <Link href="/admin/users" className="text-role-body-small text-accent hover:underline">Back to users</Link>
          <h1 className="text-role-title text-ink">{profile?.fullName || profile?.email || auth?.email || "User"}</h1>
          <p className="text-role-body-small text-fg-secondary">Account metadata only. Resumes, documents and prompts are never shown here.</p>
        </header>

        <section aria-labelledby="meta-h">
          <H2 id="meta-h">Account</H2>
          <Facts
            items={[
              ["User id", <code key="i">{id}</code>],
              ["Email", auth?.email ?? profile?.email ?? "-"],
              ["Email confirmed", auth ? (auth.emailConfirmed ? "Yes" : "No") : "-"],
              ["Signed up", formatDate(auth?.createdAt ?? profile?.createdAt)],
              ["Last sign-in", formatDate(auth?.lastSignInAt)],
              ["Plan", <span key="p" className="inline-flex items-center gap-2"><PlanBadge state={detail.planState} />{profile?.expiresAt ? `Pass ends ${formatDate(profile.expiresAt)}` : null}</span>],
              ["Staff role", detail.role.kind === "ok" ? <RoleBadge key="r" role={detail.role.value} /> : "Not set up"],
              ["Status", detail.suspended.kind === "ok" ? (suspended ? `Suspended${detail.suspended.value.reason ? `: ${detail.suspended.value.reason}` : ""}` : "Active") : "Not set up"],
            ]}
          />
        </section>

        <section aria-labelledby="actions-h">
          <H2 id="actions-h">Actions</H2>
          {can(role, "write") ? (
            <UserActionsPanel userId={id} suspended={suspended} activeGrants={active} />
          ) : (
            <p className="text-role-body-small text-fg-secondary">Your role is read-only. Ask an admin or the founder to make changes.</p>
          )}
        </section>

        <section aria-labelledby="grants-h">
          <H2 id="grants-h">Grants and blocks</H2>
          <Section result={detail.grants} what="Grants">
            {(list) => list.length === 0 ? <p className="text-role-body-small text-fg-secondary">None yet.</p> : (
              <Table>
                <TableHeader><TableRow><TableHead scope="col">What</TableHead><TableHead scope="col">State</TableHead><TableHead scope="col">Reason</TableHead><TableHead scope="col">Created</TableHead></TableRow></TableHeader>
                <TableBody>
                  {list.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell>{grantLabel(g)}</TableCell>
                      <TableCell>{g.revokedAt ? "Revoked" : isActive(g, now) ? "Active" : "Expired"}</TableCell>
                      <TableCell>{g.reason ?? "-"}</TableCell>
                      <TableCell>{formatDate(g.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
        </section>

        <section aria-labelledby="pay-h">
          <H2 id="pay-h">Payments</H2>
          <Section result={detail.payments} what="Payments">
            {(list) => list.length === 0 ? <p className="text-role-body-small text-fg-secondary">No payments.</p> : (
              <Table>
                <TableHeader><TableRow><TableHead scope="col">Plan</TableHead><TableHead scope="col">Amount</TableHead><TableHead scope="col">Status</TableHead><TableHead scope="col">Access until</TableHead><TableHead scope="col">Date</TableHead></TableRow></TableHeader>
                <TableBody>
                  {list.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>{p.planId}</TableCell>
                      <TableCell>{formatPaymentAmount(p.amountPaise, p.currency)}</TableCell>
                      <TableCell>{p.status}</TableCell>
                      <TableCell>{formatDate(p.grantedUntil)}</TableCell>
                      <TableCell>{formatDate(p.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
        </section>

        <section aria-labelledby="usage-h">
          <H2 id="usage-h">Feature and AI usage</H2>
          <div className="grid gap-6 lg:grid-cols-2">
            <Section result={detail.usage} what="Feature usage">
              {(list) => list.length === 0 ? <p className="text-role-body-small text-fg-secondary">No feature use recorded.</p> : (
                <Table>
                  <TableHeader><TableRow><TableHead scope="col">Feature</TableHead><TableHead scope="col">This month</TableHead><TableHead scope="col">Recorded total</TableHead></TableRow></TableHeader>
                  <TableBody>{list.map((u) => <TableRow key={u.feature}><TableCell>{u.feature}</TableCell><TableCell>{u.month}</TableCell><TableCell>{u.total}</TableCell></TableRow>)}</TableBody>
                </Table>
              )}
            </Section>
            <Section result={detail.aiUsage} what="AI usage">
              {(ai) => (
                <div>
                  <p className="mb-2 text-role-body-small text-fg-secondary">
                    This month: {ai.month.requests} requests, about ${ai.month.costUsd.toFixed(4)} (estimate), {ai.month.inputTokens + ai.month.outputTokens} tokens.
                  </p>
                  {ai.byFeature.length > 0 ? (
                    <Table>
                      <TableHeader><TableRow><TableHead scope="col">Feature</TableHead><TableHead scope="col">Requests</TableHead><TableHead scope="col">Cost (est.)</TableHead></TableRow></TableHeader>
                      <TableBody>{ai.byFeature.map((f) => <TableRow key={f.feature}><TableCell>{f.feature}</TableCell><TableCell>{f.requests}</TableCell><TableCell>${f.costUsd.toFixed(4)}</TableCell></TableRow>)}</TableBody>
                    </Table>
                  ) : null}
                </div>
              )}
            </Section>
          </div>
        </section>

        <section aria-labelledby="notes-h">
          <H2 id="notes-h">Internal notes</H2>
          <Section result={detail.notes} what="Notes">
            {(list) => list.length === 0 ? <p className="text-role-body-small text-fg-secondary">No notes.</p> : (
              <ul className="space-y-3">
                {list.map((n) => (
                  <li key={n.id} className="rounded-control border border-hairline p-3">
                    <p className="whitespace-pre-wrap text-role-body text-fg-primary">{n.body}</p>
                    <p className="mt-1 text-role-caption text-fg-secondary">{formatDate(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </section>

        <section aria-labelledby="audit-h">
          <H2 id="audit-h">Recent admin activity on this account</H2>
          <Section result={detail.audit} what="Audit entries">
            {(list) => list.length === 0 ? <p className="text-role-body-small text-fg-secondary">Nothing yet.</p> : (
              <Table>
                <TableHeader><TableRow><TableHead scope="col">When</TableHead><TableHead scope="col">Action</TableHead><TableHead scope="col">Details</TableHead></TableRow></TableHeader>
                <TableBody>{list.map((a) => <TableRow key={a.id}><TableCell>{formatDate(a.createdAt)}</TableCell><TableCell>{a.action}</TableCell><TableCell className="break-all">{JSON.stringify(a.details).slice(0, 200)}</TableCell></TableRow>)}</TableBody>
              </Table>
            )}
          </Section>
        </section>
      </PageContainer>
    </main>
  );
}
