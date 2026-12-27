import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { PageContainer } from "@/components/ui/page-container";
import { JobPreparation, ResumeTopics, TodayPreparation } from "@/components/vault/prep/Connections";
import { PreparationView, preparationTab } from "@/components/vault/prep/PreparationView";
import { getSessionUser } from "@/lib/auth/session-server";
import { logRouteError } from "@/lib/security/log";
import { loadTopicResults, vaultAiAvailable } from "@/lib/vault/ai-server";
import { topicStrengths } from "@/lib/vault/ai-topics";
import { todayBlock } from "@/lib/vault/connect";
import { loadConnections, loadJobPreps, type Connections } from "@/lib/vault/connect-server";
import { prepKey, type Preparation, type PrepRow } from "@/lib/vault/prep";
import { searchPublishedExperiences } from "@/lib/vault-server";
import { listPurchasedGuides, loadPreparation, prepAvailable } from "@/lib/vault/prep-server";
import { listBookmarkedGuideIds } from "@/lib/vault/reactions-store";

export const metadata: Metadata = { title: "My preparation | WorkGraph", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ tab?: string | string[] }> };

function orNull<T>(scope: string, work: Promise<T>): Promise<T | null> {
  return work.catch((error) => {
    logRouteError(scope, error);
    return null;
  });
}

async function savedGuides(userId: string) {
  const ids = await listBookmarkedGuideIds(userId);
  const list = await searchPublishedExperiences({ sort: "newest" }, { ids, page: 1, preview: false });
  return {
    total: list.total,
    guides: list.experiences.map(({ id, company, role }) => ({ id, company, role })),
  };
}

/** Every question with a mark or a note, once. */
function markedRows(prep: Preparation | null): PrepRow[] {
  const rows = prep ? [...prep.revise, ...prep.saved, ...prep.completed] : [];
  return [...new Map(rows.map((row) => [prepKey(row), row])).values()];
}

/** Reads job postings and guides, so it arrives after the rest of the page. */
async function Jobs({ userId, from }: { userId: string; from: Connections }) {
  return <JobPreparation jobs={(await orNull("vault/preparation-jobs", loadJobPreps(userId, from))) ?? []} />;
}

export default async function PreparationPage({ searchParams }: PageProps) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/interview-vault/preparation");
  if (!(await prepAvailable())) redirect("/interview-vault");

  const tab = preparationTab((await searchParams).tab);
  const [prep, purchased, saved, connections] = await Promise.all([
    orNull("vault/preparation", loadPreparation(user.id)),
    orNull("vault/preparation-purchased", listPurchasedGuides(user.id)),
    orNull("vault/preparation-saved", savedGuides(user.id)),
    loadConnections(user.id),
  ]);
  const results = (await vaultAiAvailable()) ? await orNull("vault/preparation-topics", loadTopicResults(user.id)) : null;
  const strengths = results && topicStrengths(results, prep?.topics ?? []);

  const today = todayBlock({
    now: new Date(),
    applications: connections.applications,
    rows: markedRows(prep),
    strengths: strengths ?? [],
    topics: connections.topics,
    answeredAt: results?.map((result) => result.createdAt) ?? [],
  });

  return (
    <PageContainer width="reading">
      <PreparationView
        tab={tab}
        prep={prep}
        purchased={purchased}
        saved={saved}
        topicStrengths={strengths}
        today={<TodayPreparation block={today} />}
        suggestions={
          <>
            <Suspense fallback={null}>
              <Jobs userId={user.id} from={connections} />
            </Suspense>
            <ResumeTopics topics={connections.topics} />
          </>
        }
      />
    </PageContainer>
  );
}
