import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";

import { CompanyRequests, DebriefCard, SightingRow, TakedownCard } from "@/components/admin/DebriefReview";
import { requireStaffPage } from "@/lib/access/require-staff";
import { contributionsEnabled } from "@/lib/questions/flags";
import { readReviewQueue } from "@/lib/questions/review-store";
import { loadQuestionBank } from "@/lib/questions/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Debrief review", robots: { index: false, follow: false } };

export default async function AdminDebriefsPage() {
  // Submissions and complaints hold private details, so support staff cannot open this page.
  await requireStaffPage("admin");
  const [queue, bank] = await Promise.all([readReviewQueue(), loadQuestionBank()]);

  return (
    <main id="main-content">
      <PageContainer gap="none" className="space-y-8 py-8">
      <PageHeader
        title="Debrief review"
        description={
          <>
            Nothing is public until you approve it. The public form is {contributionsEnabled() ? "open" : "closed"}.
          </>
        }
      />

        {queue.kind !== "ok" ? (
          <p role="alert" className="text-sm text-destructive">
            {queue.kind === "missing" ? "Run supabase/question-bank-run-now.sql first." : "Could not load the queue."}
          </p>
        ) : (
          <>
            <section aria-labelledby="pending" className="space-y-4">
              <h2 id="pending" className="text-lg font-semibold">
                Reports waiting ({queue.pendingTotal})
              </h2>
              {queue.submissions.length === 0 ? <p className="text-sm">Nothing is waiting.</p> : null}
              {queue.submissions.map((submission) => (
                <DebriefCard key={submission.id} submission={submission} companies={bank.companies} />
              ))}
            </section>

            <section aria-labelledby="takedowns" className="space-y-4">
              <h2 id="takedowns" className="text-lg font-semibold">
                Removal requests ({queue.takedownTotal})
              </h2>
              {queue.takedowns.length === 0 ? <p className="text-sm">None open.</p> : null}
              {queue.takedowns.map((request) => (
                <TakedownCard key={request.id} request={request} />
              ))}
            </section>

            <section aria-labelledby="sightings" className="space-y-3">
              <h2 id="sightings" className="text-lg font-semibold">
                &quot;I got this too&quot;
              </h2>
              {queue.sightings.length === 0 ? <p className="text-sm">None waiting.</p> : null}
              {queue.sightings.map((entry) => (
                <SightingRow key={entry.questionId} {...entry} />
              ))}
            </section>

            <CompanyRequests requests={queue.requests} />
          </>
        )}
      </PageContainer>
    </main>
  );
}
