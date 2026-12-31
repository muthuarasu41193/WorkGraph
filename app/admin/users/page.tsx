import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";

import { LoadNotice, PageHeader, PlanBadge, RoleBadge, SetupNotice, formatDate } from "@/components/admin/AdminBits";
import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { UserFilters } from "@/components/admin/UserFilters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";
import { listDates } from "@/lib/admin/period";
import { listUsers } from "@/lib/admin/read-users";
import { parseUserListQuery, type UserListQuery } from "@/lib/admin/schemas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin users", robots: { index: false, follow: false } };

function pageHref(query: UserListQuery, page: number): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, page })) {
    if (value !== undefined && value !== "" && !(key === "page" && value === 1) && !(key === "sort" && value === "newest")) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `/admin/users?${text}` : "/admin/users";
}

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { role } = await requireStaffPage("support");
  const params = await searchParams;
  const dates = listDates(params, new Date());
  const query = parseUserListQuery({ ...params, from: dates?.from, to: dates?.to });
  const result = await listUsers(query);
  const pageCount = result.kind === "ok" ? Math.max(1, Math.ceil(result.value.total / result.value.pageSize)) : 1;

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader title="Users" intro="Search by name, email or user id. The dates filter by signup day. Account metadata only." />
        <PeriodFilter path="/admin/users" period={dates} allLabel="All time" keep={{ q: query.q, plan: query.plan, role: query.role, status: query.status, sort: query.sort === "newest" ? undefined : query.sort }} />
        <UserFilters query={query} canExport={can(role, "export")} />
        {result.kind === "missing" ? <SetupNotice what="This filter" /> : null}
        {result.kind === "error" ? <LoadNotice what="users" /> : null}
        {result.kind === "ok" ? (
          <>
            {result.value.setupMissing ? <SetupNotice what="Role, status and complimentary columns" /> : null}
            <p className="mb-2 text-role-caption text-fg-secondary" aria-live="polite">
              {result.value.total.toLocaleString("en-US")} users, page {query.page} of {pageCount}
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">User</TableHead>
                  <TableHead scope="col">Signed up</TableHead>
                  <TableHead scope="col">Plan</TableHead>
                  <TableHead scope="col">Role</TableHead>
                  <TableHead scope="col">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.value.items.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <Link href={`/admin/users/${user.id}`} className="font-medium text-accent underline-offset-4 hover:underline">
                        {user.fullName || user.email || user.id}
                      </Link>
                      <div className="text-role-caption text-fg-secondary">{user.email ?? "No email"}</div>
                    </TableCell>
                    <TableCell>{formatDate(user.createdAt)}</TableCell>
                    <TableCell><PlanBadge state={user.planState} /></TableCell>
                    <TableCell><RoleBadge role={user.role} /></TableCell>
                    <TableCell>{user.suspended ? "Suspended" : "Active"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {result.value.items.length === 0 ? <p className="mt-4 text-role-body text-fg-secondary">No users match these filters.</p> : null}
            <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-role-body-small">
              {query.page > 1 ? <Link href={pageHref(query, query.page - 1)} className="text-accent hover:underline">Previous page</Link> : null}
              {query.page < pageCount ? <Link href={pageHref(query, query.page + 1)} className="text-accent hover:underline">Next page</Link> : null}
            </nav>
          </>
        ) : null}
      </PageContainer>
    </main>
  );
}
