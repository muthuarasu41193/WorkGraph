import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { QuestionBrowser } from "@/components/questions/QuestionBrowser";
import { LabelKey } from "@/components/questions/QuestionList";
import { breadcrumbJsonLd, isFilteredView, jsonLdString } from "@/lib/growth/seo";
import { parseFilters } from "@/lib/questions/filters";
import { loadCompanyJobs, loadQuestionBank } from "@/lib/questions/server";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function findCompany(slug: string) {
  const bank = await loadQuestionBank();
  return { bank, company: bank.companies.find((item) => item.slug === slug) ?? null };
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { company } = await findCompany((await params).slug);
  if (!company) return { title: "Interview questions | WorkGraph", robots: { index: false, follow: false } };
  const description = `Practice questions and open jobs for ${company.name}. WorkGraph is not affiliated with ${company.name}.`;
  const path = `/interview-vault/companies/${company.slug}`;
  return {
    title: `${company.name} interview preparation | WorkGraph`,
    description,
    alternates: { canonical: path },
    openGraph: { title: `${company.name} interview preparation`, description, url: path },
    // Filtered lists repeat the main list.
    robots: isFilteredView(await searchParams) ? { index: false, follow: true } : undefined,
  };
}

export default async function CompanyPage({ params, searchParams }: Props) {
  const { bank, company } = await findCompany((await params).slug);
  if (bank.questions.length === 0) redirect("/interview-vault");
  if (!company) notFound();

  const questions = bank.questions.filter((question) => question.companySlug === company.slug);
  const [jobs, search] = await Promise.all([loadCompanyJobs(company.jobKeys), searchParams]);
  const filters = { ...parseFilters(search), company: undefined };

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Interview Vault", path: "/interview-vault" },
    { name: "Interview questions", path: "/interview-vault/questions" },
    { name: `${company.name} interview preparation`, path: `/interview-vault/companies/${company.slug}` },
  ]);

  return (
    <div className="space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }} />
      <header className="space-y-2">
        <Link href="/interview-vault/questions" className="text-sm underline">
          All companies
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{company.name} interview preparation</h1>
        <p className="text-sm text-muted-foreground">
          WorkGraph is not affiliated with or endorsed by {company.name}. A free account opens 5 full questions a month.
        </p>
        <LabelKey hasReported={questions.some((question) => question.label === "reported")} />
      </header>

      <QuestionBrowser path={`/interview-vault/companies/${company.slug}`} questions={questions} filters={filters} />

      {jobs.length > 0 ? (
        <section aria-labelledby="open-jobs" className="space-y-3">
          <h2 id="open-jobs" className="text-lg font-semibold">
            Open jobs at {company.name}
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {jobs.map((job) => (
              <li key={job.id} className="p-4">
                <a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="font-medium underline">
                  {job.title}
                </a>
                {job.location ? <p className="text-sm text-muted-foreground">{job.location}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
