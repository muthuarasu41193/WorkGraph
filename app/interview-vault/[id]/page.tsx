import { notFound } from "next/navigation";
import VaultExperienceDetail from "@/components/vault/VaultExperienceDetail";
import { getSessionUser } from "@/lib/auth/session-server";
import { requestCurrency } from "@/lib/billing/request-currency";
import {
  getExperienceView,
  getRelatedExperiences,
  listReviewsForExperience,
} from "@/lib/vault-server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { countResourceLinks, loadResourceLinks } from "@/lib/vault/resources-store";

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

  const [reviews, related, resources, resourceCount] = await Promise.all([
    listReviewsForExperience(id),
    getRelatedExperiences(view.experience),
    view.unlocked ? loadResourceLinks(id) : [],
    view.unlocked ? 0 : countResourceLinks(id),
  ]);

  const chargeCurrency = await requestCurrency();

  return (
    <VaultExperienceDetail
      chargeCurrency={chargeCurrency}
      experience={view.experience}
      preview={view.preview}
      resources={resources}
      resourceCount={resourceCount}
      fullContent={view.full_content}
      unlocked={view.unlocked}
      isOwner={view.is_owner}
      initialReviews={reviews}
      related={related}
      isLoggedIn={Boolean(user)}
      evidenceLabels={view.evidence_labels}
      outline={view.outline}
      freshness={view.freshness}
      canReview={view.can_review}
      canRequestRefund={view.can_request_refund}
      refundWindowDays={view.refund_window_days}
    />
  );
}
