import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";

import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { LoadNotice, PageHeader, SetupNotice, formatDate } from "@/components/admin/AdminBits";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { listDates } from "@/lib/admin/period";
import { AUDIT_PAGE_SIZE, listAudit } from "@/lib/admin/read-lists";
import { formFieldClasses } from "@/lib/form-field-styles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Audit log", robots: { index: false, follow: false } };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 100) ?? "";

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaffPage("admin");
  const params = await searchParams;
  const q = first(params.q);
  const page = Math.min(1000, Math.max(1, Number.parseInt(first(params.page), 10) || 1));
  const dates = listDates(params, new Date());
  const range = { ...(dates?.from ? { from: dates.from } : {}), ...(dates?.to ? { to: dates.to } : {}) };
  const result = await listAudit({ q: q || undefined, page, ...range });
  const href = (n: number) => `/admin/audit?${new URLSearchParams({ ...(q ? { q } : {}), ...range, page: String(n) })}`;

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader title="Audit log" intro="Every admin change, newest first. Entries cannot be edited or removed. Search by action (for example user.suspend) or by a user id." />
        <PeriodFilter path="/admin/audit" period={dates} allLabel="All time" keep={{ q: q || undefined }} />
        <form method="get" action="/admin/audit" role="search" aria-label="Search the audit log" className="mb-6 flex flex-wrap items-end gap-3">
          <div className="flex min-w-64 flex-1 flex-col gap-1">
            <label htmlFor="au-q" className="text-role-caption text-fg-secondary">Action or user id</label>
            <input id="au-q" name="q" defaultValue={q} maxLength={100} className={formFieldClasses} />
          </div>
          {Object.entries(range).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <Button type="submit">Search</Button>
        </form>
        {result.kind === "missing" ? <SetupNotice what="The audit log" /> : null}
        {result.kind === "error" ? <LoadNotice what="the audit log" /> : null}
        {result.kind === "ok" ? (
          <>
            <p className="mb-2 text-role-caption text-fg-secondary" aria-live="polite">{result.value.total.toLocaleString("en-US")} entries</p>
            <Table>
              <TableHeader><TableRow><TableHead scope="col">When</TableHead><TableHead scope="col">Who</TableHead><TableHead scope="col">Action</TableHead><TableHead scope="col">Target</TableHead><TableHead scope="col">Details</TableHead></TableRow></TableHeader>
              <TableBody>
                {result.value.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDate(row.createdAt)}</TableCell>
                    <TableCell className="break-all">{row.actorLabel}</TableCell>
                    <TableCell>{row.action}</TableCell>
                    <TableCell>{row.targetUserId ? <Link href={`/admin/users/${row.targetUserId}`} className="text-accent hover:underline">Open user</Link> : "-"}</TableCell>
                    <TableCell className="break-all">{JSON.stringify(row.details).slice(0, 200)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {result.value.rows.length === 0 ? <p className="mt-4 text-role-body text-fg-secondary">No entries.</p> : null}
            <nav aria-label="Pages" className="mt-4 flex gap-4 text-role-body-small">
              {page > 1 ? <Link href={href(page - 1)} className="text-accent hover:underline">Previous page</Link> : null}
              {page * AUDIT_PAGE_SIZE < result.value.total ? <Link href={href(page + 1)} className="text-accent hover:underline">Next page</Link> : null}
            </nav>
          </>
        ) : null}
      </PageContainer>
    </main>
  );
}
