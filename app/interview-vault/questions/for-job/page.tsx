import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/vault/BackLink";
import type { Metadata } from "next";
import Link from "next/link";

import { JobMatchForm } from "@/components/questions/JobMatchForm";
import { getSessionUser } from "@/lib/auth/session-server";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { loadApplicationSubject, loadJobSubject } from "@/lib/prep-pack/countdown-server";
import { JD_MAX } from "@/lib/questions/match/limits";
import { plainText } from "@/lib/questions/match/skills";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Questions for your job description | WorkGraph",
  description: "Paste a job description and practise technical interview questions for it.",
  alternates: { canonical: "/interview-vault/questions/for-job" },
};

const LOOKUPS_PER_MINUTE = 30;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

export default async function QuestionsForJobPage({ searchParams }: Props) {
  const params = await searchParams;
  const applicationId = first(params.application);
  const jobId = first(params.job);
  const user = await getSessionUser();

  const query = applicationId
    ? `?application=${encodeURIComponent(applicationId)}`
    : jobId
      ? `?job=${encodeURIComponent(jobId)}`
      : "";
  const loginHref = `/login?next=${encodeURIComponent(`/interview-vault/questions/for-job${query}`)}`;

  // A job or tracker card fills the box; nothing runs until the person asks.
  let subject = null;
  if (user && (applicationId || jobId) && checkRateLimit(`for-job:${user.id}`, { limit: LOOKUPS_PER_MINUTE, windowMs: 60_000 }).allowed) {
    subject = applicationId
      ? await loadApplicationSubject(user.id, applicationId)
      : await loadJobSubject(jobId!);
  }
  const initialText = subject
    ? `${subject.target.title}\n\n${plainText(subject.target.description)}`.trim().slice(0, JD_MAX)
    : "";

  return (
    <PageContainer width={user ? "default" : "reading"}>
      <div className="space-y-2">
        <BackLink href="/interview-vault/questions">All questions</BackLink>
        <PageHeader title="Questions for your job description" />
        {subject ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {subject.target.company ? <CompanyLogo company={subject.target.company} size="sm" /> : null}
            Filled in from {subject.target.title}
            {subject.target.company ? ` at ${subject.target.company}` : ""}.
            {plainText(subject.target.description) ? "" : " The posting text is not available, so add what you know of it."}
          </p>
        ) : null}
      </div>
      {user ? (
        <JobMatchForm
          key={query}
          userId={user.id}
          scope={query}
          initialText={initialText}
        />
      ) : (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <p>Sign in to paste a job description and get questions for it.</p>
          <p className="flex gap-4">
            <Link className="underline" href="/signup">
              Create a free account
            </Link>
            <Link className="underline" href={loginHref}>
              Sign in
            </Link>
          </p>
        </section>
      )}
    </PageContainer>
  );
}
