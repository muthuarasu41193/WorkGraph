import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";

import { PeriodFilter } from "@/components/admin/PeriodFilter";
import { LoadNotice, PageHeader, SetupNotice, formatDate } from "@/components/admin/AdminBits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaffPage } from "@/lib/access/require-staff";
import { listDates } from "@/lib/admin/period";
import { formatPaymentAmount } from "@/lib/billing/inr";
import { PAYMENT_STATUSES, listPayments, parsePaymentQuery, type PaymentListQuery } from "@/lib/admin/read-billing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin payments", robots: { index: false, follow: false } };

const FILTER_LABEL: Record<(typeof PAYMENT_STATUSES)[number], string> = {
  paid: "Paid",
  refunded: "Refunded",
  failed: "Failed",
  created: "Not completed",
};

function href(query: PaymentListQuery, patch: Partial<PaymentListQuery>): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.status) params.set("status", next.status);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  const text = params.toString();
  return text ? `/admin/payments?${text}` : "/admin/payments";
}

function statusText(status: string, refundAmountPaise: number | null): string {
  if (status === "paid" && (refundAmountPaise ?? 0) > 0) return "Paid, partly refunded";
  return FILTER_LABEL[status as keyof typeof FILTER_LABEL] ?? status;
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaffPage("support");
  const params = await searchParams;
  const dates = listDates(params, new Date());
  const query = parsePaymentQuery({ ...params, from: dates?.from, to: dates?.to });
  const result = await listPayments(query);
  const pageCount = result.kind === "ok" ? Math.max(1, Math.ceil(result.value.total / result.value.pageSize)) : 1;

  return (
    <main id="main-content">
      <PageContainer gap="none" className="py-8">
        <PageHeader
          title="Payments"
          intro="Every row is a real payment record. Nothing is estimated or filled in. Refunds are recorded when the payment provider reports them. This page is read-only."
        />
        <PeriodFilter path="/admin/payments" period={dates} allLabel="All time" keep={{ status: query.status }} />
        <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2 text-role-body-small">
          <Link href={href(query, { status: undefined, page: 1 })} aria-current={query.status ? undefined : "page"} className="rounded-control border border-hairline px-3 py-1 hover:border-ink aria-[current=page]:bg-surface-sunken">
            All
          </Link>
          {PAYMENT_STATUSES.map((status) => (
            <Link key={status} href={href(query, { status, page: 1 })} aria-current={query.status === status ? "page" : undefined} className="rounded-control border border-hairline px-3 py-1 hover:border-ink aria-[current=page]:bg-surface-sunken">
              {FILTER_LABEL[status]}
            </Link>
          ))}
        </nav>
        {result.kind === "missing" ? <SetupNotice what="Payments" /> : null}
        {result.kind === "error" ? <LoadNotice what="payments" /> : null}
        {result.kind === "ok" ? (
          <>
            {result.value.refundColumnsMissing ? <SetupNotice what="Refund details" /> : null}
            <p className="mb-2 text-role-caption text-fg-secondary" aria-live="polite">
              {result.value.total.toLocaleString("en-US")} payments, page {query.page} of {pageCount}
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Date</TableHead>
                  <TableHead scope="col">Account</TableHead>
                  <TableHead scope="col">For</TableHead>
                  <TableHead scope="col">Amount</TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col">Refund</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.value.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDate(row.createdAt)}</TableCell>
                    <TableCell>
                      {row.userId ? (
                        <Link href={`/admin/users/${row.userId}`} className="text-accent underline-offset-4 hover:underline">
                          {row.userLabel ?? row.userId}
                        </Link>
                      ) : (
                        <span className="text-fg-secondary">Account deleted</span>
                      )}
                    </TableCell>
                    <TableCell>{row.planId.startsWith("vault:") ? "Interview Vault guide" : row.planId}</TableCell>
                    <TableCell>{formatPaymentAmount(row.amountPaise, row.currency)}</TableCell>
                    <TableCell>{statusText(row.status, row.refundAmountPaise)}</TableCell>
                    <TableCell>
                      {row.refundAmountPaise ? `${formatPaymentAmount(row.refundAmountPaise, row.currency)} on ${formatDate(row.refundedAt)}` : "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {result.value.items.length === 0 ? <p className="mt-4 text-role-body text-fg-secondary">No payments match this filter.</p> : null}
            <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-role-body-small">
              {query.page > 1 ? <Link href={href(query, { page: query.page - 1 })} className="text-accent hover:underline">Previous page</Link> : null}
              {query.page < pageCount ? <Link href={href(query, { page: query.page + 1 })} className="text-accent hover:underline">Next page</Link> : null}
            </nav>
          </>
        ) : null}
      </PageContainer>
    </main>
  );
}
