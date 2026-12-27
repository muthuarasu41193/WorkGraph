import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CompanyRequestForm } from "@/components/questions/ContributeActions";
import { QuestionBrowser } from "@/components/questions/QuestionBrowser";
import { LabelKey } from "@/components/questions/QuestionList";
import { getSessionUser } from "@/lib/auth/session-server";
import { isFilteredView } from "@/lib/growth/seo";
import { openQuestion } from "@/lib/questions/open-source/data";
import { isImportedSource } from "@/lib/questions/open-source/sources";
import { filterQuestions, parseFilters } from "@/lib/questions/filters";
import { contributionsEnabled } from "@/lib/questions/flags";
import { loadQuestionBank } from "@/lib/questions/server";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const description = "Practise technical interview questions by company, role, topic and round.";
  return {
    title: "Interview questions by company | WorkGraph",
    description,
    alternates: { canonical: "/interview-vault/questions" },
    openGraph: { title: "Interview questions by company", description, url: "/interview-vault/questions" },
    // Filtered lists repeat the main list.
    robots: isFilteredView(await searchParams) ? { index: false, follow: true } : undefined,
  };
}

export default async function QuestionsPage({ searchParams }: Props) {
  const bank = await loadQuestionBank();
  if (bank.questions.length === 0) redirect("/interview-vault");

  const filters = parseFilters(await searchParams);
  const user = await getSessionUser();
  const companyNames = new Map(bank.companies.map((company) => [company.slug, company.name]));

  return (
    <PageContainer>
      <div className="space-y-2">
        <PageHeader title="Interview questions" />
        <p className="text-sm text-muted-foreground">
          Practise by company, role and round. Or{" "}
          <Link href="/interview-vault/questions/for-job" className="underline">
            paste a job description
          </Link>{" "}
          to get questions for that job.
        </p>
        <p className="text-sm text-muted-foreground">
          Practice questions are written by WorkGraph, not asked by the company. Logos belong to their owners;
          WorkGraph is not affiliated with these companies.
        </p>
        <details className="text-sm">
          <summary className={cn("flex min-h-11 cursor-pointer items-center", FOCUS_RING)}>
            What is free, and what the labels mean
          </summary>
          <div className="space-y-2 pb-2">
            <p className="text-muted-foreground">
              Every title is free to browse. A free account opens 5 full questions with answer checklists each month;
              a Pass opens all of them. Open-source questions under CC BY are always free to read.{" "}
              <Link href="/pricing" className="underline">See prices</Link>
            </p>
            <p className="text-muted-foreground">
              Technical rounds are shown first. Choose a round to see aptitude, managerial or HR questions.
            </p>
            <LabelKey
              hasReported={bank.questions.some((question) => question.label === "reported")}
              hasOpenSource={bank.questions.some((question) => {
                const meta = openQuestion(question.id);
                return meta !== null && isImportedSource(meta.source);
              })}
            />
          </div>
        </details>
        {contributionsEnabled() ? (
          <p className="text-sm">
            Interviewed lately?{" "}
            <Link href="/interview-vault/debrief" className="underline">
              Tell us what you were asked
            </Link>{" "}
            and earn Pass days or unlocks once it is approved.
          </p>
        ) : null}
      </div>

      <nav aria-label="Companies" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {bank.companies.map((company) => {
          // The number the company page lists when it opens.
          const count = filterQuestions(bank.questions, { company: company.slug, page: 1 }).length;
          return (
            <Link
              key={company.slug}
              href={`/interview-vault/companies/${company.slug}`}
              className={cn("flex min-w-0 items-center gap-3 rounded-control border border-hairline bg-surface-raised p-3 hover:border-accent", FOCUS_RING)}
            >
              <CompanyLogo company={company.name} />
              <span className="min-w-0">
                <span className="line-clamp-2 break-words text-sm font-semibold">{company.name}</span>
                <span className="block text-role-caption text-ink-muted">
                  {count === 1 ? "1 question" : `${count} questions`}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <QuestionBrowser
        path="/interview-vault/questions"
        questions={bank.questions}
        filters={filters}
        companyNames={companyNames}
      />

      {user ? <CompanyRequestForm /> : null}
    </PageContainer>
  );
}
