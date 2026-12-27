import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DebriefForm } from "@/components/questions/DebriefForm";
import { listApplicationsForUser } from "@/lib/applications-server";
import type { Application } from "@/lib/applications";
import { getSessionUser } from "@/lib/auth/session-server";
import { REWARDED_PER_MONTH } from "@/lib/questions/contribute";
import { contributionsEnabled } from "@/lib/questions/flags";
import { interviewPrefill, interviewsToReport } from "@/lib/questions/prefill";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Share your interview | WorkGraph",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function myApplications(): Promise<Application[]> {
  try {
    return await listApplicationsForUser();
  } catch {
    return [];
  }
}

export default async function DebriefPage({ searchParams }: Props) {
  if (!contributionsEnabled()) notFound();

  const search = await searchParams;
  const applicationId = typeof search.application === "string" ? search.application : null;
  const user = await getSessionUser();
  const applications = user ? await myApplications() : [];
  const prefill = interviewPrefill(applications, applicationId, new Date());
  const others = interviewsToReport(applications, new Date()).filter((row) => row.id !== applicationId);

  return (
    <PageContainer width="reading">
      <div className="space-y-2">
        <PageHeader title="How did the interview go?" />
        <p className="text-sm text-muted-foreground">
          About 90 seconds. Reports are private until a person approves them, and are published without your name. Your
          first approved report gives 7 days of Pass; each later one gives 10 question unlocks, up to{" "}
          {REWARDED_PER_MONTH} rewarded reports a month.
        </p>
      </div>

      {!user ? (
        <p className="rounded-xl border bg-card p-5">
          <Link className="underline" href="/login?next=/interview-vault/debrief">
            Sign in
          </Link>{" "}
          or{" "}
          <Link className="underline" href="/signup">
            create a free account
          </Link>{" "}
          to send a report.
        </p>
      ) : (
        <>
          {others.length > 0 ? (
            <nav aria-label="Your interviews" className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">From your tracker:</span>
              {others.map((row) => (
                <Link
                  key={row.id}
                  href={`/interview-vault/debrief?application=${row.id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-control border border-hairline px-3 hover:bg-muted"
                >
                  <CompanyLogo company={row.company} size="sm" />
                  {row.company} · {row.role}
                </Link>
              ))}
            </nav>
          ) : null}
          {/* The key resets the typed fields when another tracker row is picked. */}
          <DebriefForm key={applicationId ?? "blank"} {...prefill} />
        </>
      )}
    </PageContainer>
  );
}
