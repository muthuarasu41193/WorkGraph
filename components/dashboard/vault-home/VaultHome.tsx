import { listApplicationsForUser } from "@/lib/applications-server";
import { countFollowUpsNeedingAttention } from "@/lib/applications-followup";
import { loadAccountView } from "@/lib/billing/account-load";
import { statusHeadline } from "@/lib/billing/account-view";
import { chargeAmount, passPriceNote } from "@/lib/billing/plans";
import { requestCurrency } from "@/lib/billing/request-currency";
import { formatPaymentAmount } from "@/lib/billing/usd";
import { pipelineStages } from "@/lib/home-workspace";
import { getPricingView } from "@/lib/plans/pricing-view";
import { getProfileFirstName, getTimeGreeting } from "@/lib/home-dashboard";
import { dashboardJobs, impactLine, recentGuides, timeAgo } from "@/lib/home-view";
import type { RecommendedJobCard } from "@/lib/job-dashboard";
import { savedJobsStore } from "@/lib/saved-jobs/server";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import type { Profile } from "@/lib/types";
import { loadReactionState } from "@/lib/vault/reactions";
import { reactionStore } from "@/lib/vault/reactions-store";
import { getSellerDashboard, listPublishedExperiences } from "@/lib/vault-server";

import { DashboardView } from "./DashboardView";

/** Loads the signed-in dashboard. Each block falls back to its empty state. */
export default async function VaultHome({ profile, recommendedJobs }: { profile: Profile; recommendedJobs: RecommendedJobCard[] }) {
  const configured = supabaseConfigured();
  const [published, seller, account, pricing, currency, applications] = await Promise.all([
    configured ? listPublishedExperiences().catch(() => []) : [],
    configured ? getSellerDashboard(profile.id).catch(() => null) : null,
    configured ? loadAccountView(profile.id).catch(() => null) : null,
    getPricingView(),
    requestCurrency(),
    configured ? listApplicationsForUser().catch(() => null) : null,
  ]);
  const recent = recentGuides(published);
  const store = await reactionStore();
  const reactions = store ? await loadReactionState(store, profile.id, recent.map((guide) => guide.id)) : {};
  // Bookmarks show as empty rather than failing the page if saved jobs cannot be read.
  const savedIds = await savedJobsStore()
    .then((jobs) => jobs?.listIds(profile.id) ?? [])
    .catch(() => []);
  const impact = impactLine(
    seller?.experiences.filter((guide) => guide.published_at).length ?? 0,
    seller?.total_earnings_inr ?? 0,
  );

  return (
    <DashboardView
      greeting={getTimeGreeting()}
      firstName={getProfileFirstName(profile)}
      experienceCount={published.length}
      contributions={impact.contributions}
      sales={impact.sales}
      guides={recent.map((guide) => ({
        id: guide.id,
        company: guide.company,
        role: guide.role,
        level: guide.level,
        age: timeAgo(guide.published_at),
        skills: guide.skills,
        bookmarked: reactions[guide.id]?.bookmarked ?? false,
        helpful: reactions[guide.id]?.helpful ?? false,
        helpfulCount: reactions[guide.id]?.helpfulCount ?? 0,
        own: guide.seller_id === profile.id,
      }))}
      jobs={dashboardJobs(recommendedJobs, savedIds)}
      plan={{
        headline: account ? statusHeadline(account.status) : null,
        isFree: account ? account.status.kind === "free" || account.status.kind === "expired" : true,
        usage: account?.usage ?? null,
        passes: pricing.passes.map((pass) => ({
          id: pass.id,
          label: pass.label,
          price: formatPaymentAmount(chargeAmount(pass, currency), currency),
          days: pass.days,
        })),
        priceNote: passPriceNote(currency),
      }}
      pipeline={applications ? { stages: pipelineStages(applications), followUps: countFollowUpsNeedingAttention(applications) } : null}
    />
  );
}
