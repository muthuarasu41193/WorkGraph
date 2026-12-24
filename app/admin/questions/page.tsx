import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";

import { CompanyForm } from "@/components/admin/QuestionForms";
import { requireStaffPage } from "@/lib/access/require-staff";
import { can } from "@/lib/admin/permissions";
import { ADMIN_PAGE_SIZE, listAdminCompanies, listAdminQuestions, type AdminList } from "@/lib/questions/admin-store";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Question bank", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ review?: string; page?: string }> };

export default async function AdminQuestionsPage({ searchParams }: Props) {
  const { role } = await requireStaffPage("support");
  const params = await searchParams;
  const unreviewedOnly = params.review === "needed";
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  let list: AdminList = { kind: "error" };
  let companies: Awaited<ReturnType<typeof listAdminCompanies>> = [];
  try {
    list = await listAdminQuestions({ unreviewedOnly, page });
    companies = list.kind === "ok" ? await listAdminCompanies() : [];
  } catch (error) {
    logRouteError("admin/questions-page", error);
  }

  const pageHref = (target: number) => `/admin/questions?${unreviewedOnly ? "review=needed&" : ""}page=${target}`;

  return (
    <main id="main-content">
      <PageContainer gap="none" className="space-y-6 py-8">
      <PageHeader
        title="Question bank"
        description={
          <>
            Titles are public. Question text and checklists are locked. Mark an item reviewed only after you have read it.
          </>
        }
      />

        {list.kind === "missing" ? (
          <p role="alert" className="text-sm text-destructive">
            The question tables are not set up yet. Run supabase/question-bank-run-now.sql first.
          </p>
        ) : list.kind === "error" ? (
          <p role="alert" className="text-sm text-destructive">Could not load questions.</p>
        ) : (
          <>
            <nav aria-label="Question filters" className="flex flex-wrap items-center gap-4 text-sm">
              <Link className="underline" href="/admin/questions">All</Link>
              <Link className="underline" href="/admin/questions?review=needed">Not reviewed yet</Link>
              {can(role, "write") ? <Link className="underline" href="/admin/questions/new">Add a question</Link> : null}
              <span className="text-muted-foreground">{list.total} shown by this filter</span>
            </nav>

            <ul className="divide-y rounded-xl border">
              {list.rows.map((row) => (
                <li key={row.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <Link className="font-medium underline-offset-4 hover:underline" href={`/admin/questions/${row.id}`}>
                    {row.title}
                  </Link>
                  <span className="text-sm text-muted-foreground">
                    {row.company_slug} · {row.role} · {row.status} · {row.reviewed_at ? "reviewed" : "not reviewed"}
                  </span>
                </li>
              ))}
              {list.rows.length === 0 ? <li className="p-3 text-sm text-muted-foreground">Nothing to show.</li> : null}
            </ul>

            <div className="flex gap-4 text-sm">
              {page > 1 ? <Link className="underline" href={pageHref(page - 1)}>Previous page</Link> : null}
              {page * ADMIN_PAGE_SIZE < list.total ? <Link className="underline" href={pageHref(page + 1)}>Next page</Link> : null}
            </div>

            {can(role, "write") ? (
              <section className="space-y-3 rounded-xl border p-4">
                <h2 className="text-lg font-semibold">Companies</h2>
                <p className="text-sm text-muted-foreground">
                  {companies.map((company) => company.name).join(", ") || "No companies yet."}
                </p>
                <CompanyForm />
              </section>
            ) : null}
          </>
        )}
      </PageContainer>
    </main>
  );
}
