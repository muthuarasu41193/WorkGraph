import { PageContainer } from "@/components/ui/page-container";
import { notFound } from "next/navigation";
import VaultExperienceDetail from "@/components/vault/VaultExperienceDetail";
import { getSessionUser } from "@/lib/auth/session-server";
import {
  getExperienceView,
  getRelatedExperiences,
  listReviewsForExperience,
} from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { requestBuyingOpen } from "@/lib/billing/request-region";
import { countResourceLinks, loadResourceLinks } from "@/lib/vault/resources-store";
import { vaultAiAvailable } from "@/lib/vault/ai-server";
import { loadPrepStates } from "@/lib/vault/prep-server";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

export default async function VaultExperiencePage({ params }: PageProps) {
  const { id } = await params;

  if (!supabaseConfigured()) {
    notFound();
  }

  const [view, user] = await Promise.all([getExperienceView(id), getSessionUser()]);

  if (!view) {
    notFound();
  }

  const [reviews, related, resources, resourceCount, prepStates, aiOn] = await Promise.all([
    listReviewsForExperience(id),
    getRelatedExperiences(view.experience),
    view.unlocked ? loadResourceLinks(id) : [],
    view.unlocked ? 0 : countResourceLinks(id),
    user && view.unlocked ? loadPrepStates(user.id, { experienceId: id }) : null,
    user && view.unlocked ? vaultAiAvailable() : false,
  ]);

  return (
    <PageContainer width={view.content ? "default" : "reading"}>
    <VaultExperienceDetail
      buyingOpen={await requestBuyingOpen()}
      // The guide text travels once, in `content`.
      experience={{ ...view.experience, rounds_data: [], questions_html: "", tips_html: "" }}
      preview={view.preview}
      previewOpening={view.preview_opening}
      guideType={view.guide_type}
      facts={view.facts}
      resources={resources}
      resourceCount={resourceCount}
      content={view.content}
      contents={view.contents}
      isOwner={view.is_owner}
      initialReviews={reviews}
      related={related}
      isLoggedIn={Boolean(user)}
      evidenceLabels={view.evidence_labels}
      freshness={view.freshness}
      canReview={view.can_review}
      canRequestRefund={view.can_request_refund}
      refundWindowDays={view.refund_window_days}
      prep={prepStates ? { experienceId: id, states: prepStates } : undefined}
      ai={aiOn ? { experienceId: id } : undefined}
    />
    </PageContainer>
  );
}
