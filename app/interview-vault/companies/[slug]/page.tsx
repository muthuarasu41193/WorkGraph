import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/vault/BackLink";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { QuestionBrowser } from "@/components/questions/QuestionBrowser";
import { LabelKey, QuestionList } from "@/components/questions/QuestionList";
import { breadcrumbJsonLd, isFilteredView, jsonLdString } from "@/lib/growth/seo";
import { parseFilters } from "@/lib/questions/filters";
import { matchOpenJobs, toBankQuestions } from "@/lib/questions/match/match";
import { openQuestion } from "@/lib/questions/open-source/data";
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
  const matched = matchOpenJobs(jobs, toBankQuestions(bank.questions, openQuestion));

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Interview Vault", path: "/interview-vault" },
    { name: "Interview questions", path: "/interview-vault/questions" },
    { name: `${company.name} interview preparation`, path: `/interview-vault/companies/${company.slug}` },
  ]);

  return (
    <PageContainer>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }} />
      <div className="space-y-2">
        <BackLink href="/interview-vault/questions">All companies</BackLink>
        <div className="flex items-center gap-4">
          <CompanyLogo company={company.name} size="lg" />
          <PageHeader title={`${company.name} interview preparation`} />
        </div>
        <p className="text-sm text-muted-foreground">
          WorkGraph is not affiliated with or endorsed by {company.name}. A free account opens 5 full questions a month.
        </p>
        <LabelKey hasReported={questions.some((question) => question.label === "reported")} />
      </div>

      <QuestionBrowser path={`/interview-vault/companies/${company.slug}`} questions={questions} filters={filters} />

      {matched.length > 0 ? (
        <section aria-labelledby="job-matched" className="space-y-3">
          <h2 id="job-matched" className="text-lg font-semibold">
            Matched to the job description
          </h2>
          <p className="text-sm text-muted-foreground">
            Practice questions written by WorkGraph or taken from public projects, picked for the skills in {company.name}&rsquo;s open job posts below.{" "}
            {company.name} did not write them and is not known to have asked them.
          </p>
          <QuestionList questions={matched} />
        </section>
      ) : null}

      {jobs.length > 0 ? (
        <section aria-labelledby="open-jobs" className="space-y-3">
          <h2 id="open-jobs" className="text-lg font-semibold">
            Open jobs at {company.name}
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {jobs.map((job) => (
              <li key={job.id} className="p-4">
                <a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium underline">
                  {job.title}
                </a>
                {job.location ? <p className="text-sm text-muted-foreground">{job.location}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageContainer>
  );
}
