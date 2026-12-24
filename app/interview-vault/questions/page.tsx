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
import { parseFilters } from "@/lib/questions/filters";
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
          Every title is free to browse. A free account opens 5 full questions with answer checklists each month; a
          Pass opens all of them. Open-source questions under CC BY are always free to read.{" "}
          <Link href="/pricing" className="underline">See prices</Link>
        </p>
        <p className="text-sm">
          <Link href="/interview-vault/questions/for-job" className="underline">
            Paste a job description
          </Link>{" "}
          to get questions for that job.
        </p>
        <p className="text-sm text-muted-foreground">
          Technical rounds are shown first. Choose a round to see aptitude, managerial or HR questions.
        </p>
        <LabelKey
          hasReported={bank.questions.some((question) => question.label === "reported")}
          hasOpenSource={bank.questions.some((question) => {
            const meta = openQuestion(question.id);
            return meta !== null && isImportedSource(meta.source);
          })}
        />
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

      <nav aria-label="Companies" className="flex flex-wrap gap-2">
        {bank.companies.map((company) => (
          <Link
            key={company.slug}
            href={`/interview-vault/companies/${company.slug}`}
            className={cn("inline-flex min-h-11 items-center rounded-full border border-hairline px-4 text-sm hover:bg-muted", FOCUS_RING)}
          >
            {company.name}
          </Link>
        ))}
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
