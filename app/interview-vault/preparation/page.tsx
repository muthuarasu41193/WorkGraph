import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageContainer } from "@/components/ui/page-container";
import { PreparationView, preparationTab } from "@/components/vault/prep/PreparationView";
import { getSessionUser } from "@/lib/auth/session-server";
import { logRouteError } from "@/lib/security/log";
import { loadTopicResults, vaultAiAvailable } from "@/lib/vault/ai-server";
import { topicStrengths } from "@/lib/vault/ai-topics";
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

export default async function PreparationPage({ searchParams }: PageProps) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/interview-vault/preparation");
  if (!(await prepAvailable())) redirect("/interview-vault");

  const tab = preparationTab((await searchParams).tab);
  const [prep, purchased, saved] = await Promise.all([
    orNull("vault/preparation", loadPreparation(user.id)),
    orNull("vault/preparation-purchased", listPurchasedGuides(user.id)),
    orNull("vault/preparation-saved", savedGuides(user.id)),
  ]);
  const results = (await vaultAiAvailable()) ? await orNull("vault/preparation-topics", loadTopicResults(user.id)) : null;
  const strengths = results && topicStrengths(results, prep?.topics ?? []);

  return (
    <PageContainer width="reading">
      <PreparationView tab={tab} prep={prep} purchased={purchased} saved={saved} topicStrengths={strengths} />
    </PageContainer>
  );
}
