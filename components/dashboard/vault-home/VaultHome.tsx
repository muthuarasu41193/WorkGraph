import { getProfileFirstName, getTimeGreeting } from "@/lib/home-dashboard";
import { impactLine, recentGuides, timeAgo } from "@/lib/home-view";
import type { RecommendedJobCard } from "@/lib/job-dashboard";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import type { Profile } from "@/lib/types";
import { loadReactionState } from "@/lib/vault/reactions";
import { reactionStore } from "@/lib/vault/reactions-store";
import { getSellerDashboard, listPublishedExperiences } from "@/lib/vault-server";

import { DashboardView } from "./DashboardView";

/** Loads the signed-in dashboard. Each block falls back to its empty state. */
export default async function VaultHome({ profile, recommendedJobs }: { profile: Profile; recommendedJobs: RecommendedJobCard[] }) {
  const configured = supabaseConfigured();
  const [published, seller] = await Promise.all([
    configured ? listPublishedExperiences().catch(() => []) : [],
    configured ? getSellerDashboard(profile.id).catch(() => null) : null,
  ]);
  const recent = recentGuides(published);
  const store = await reactionStore();
  const reactions = store ? await loadReactionState(store, profile.id, recent.map((guide) => guide.id)) : {};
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
      }))}
      jobs={recommendedJobs.slice(0, 3).map((job) => ({
        id: job.id,
        title: job.title,
        company: job.company,
        location: job.location,
      }))}
    />
  );
}
