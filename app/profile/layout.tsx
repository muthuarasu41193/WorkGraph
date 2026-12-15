import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import VaultHome from "@/components/dashboard/vault-home/VaultHome";
import ProfileShell from "../../components/profile/premium/ProfileShell";
import { SignedInShell } from "@/components/shell/SignedInShell";
import WorkGraphProviders from "../../components/providers/WorkGraphProviders";
import { getSessionUser } from "../../lib/auth/session-server";
import { loadProfileJobDashboard } from "../../lib/job-dashboard";
import { getStaffRole } from "@/lib/access/staff";
import { tailorHrefForUser } from "@/lib/job-tailor-link";
import { loadUserProfile } from "../../lib/load-profile";
import { supabaseConfigured } from "../../lib/supabase-enabled";
import { createServerSupabaseClient } from "../../lib/supabase";
import { loadSemanticJobMatches } from "../../lib/workgraph-dashboard";
import "../../components/profile/profile-theme.css";

export const dynamic = "force-dynamic";

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) redirect("/login?next=/profile");

  const profile = await loadUserProfile(sessionUser.id);
  if (!profile) redirect("/create-profile");

  let jobDashboard: Awaited<ReturnType<typeof loadProfileJobDashboard>> = {
    pipeline: { applied: 0, interview: 0, offers: 0, saved: 0 },
    recommended: [],
    communityPosts: [],
    liveListings: 0,
    matchedListings: 0,
    listingsBySource: {},
    feedKind: "live",
    feedDemoHint: "empty_table",
  };

  const supabase = supabaseConfigured() ? createServerSupabaseClient(await cookies()) : null;
  const [loaded, semanticJobMatches, tailorHref, staffRole] = await Promise.all([
    supabase
      ? loadProfileJobDashboard(supabase, sessionUser.id, {
          skills: profile.skills,
          headline: profile.headline,
          summary: profile.summary,
        })
      : null,
    loadSemanticJobMatches(profile, 12),
    tailorHrefForUser(sessionUser.id, profile),
    getStaffRole(sessionUser.id),
  ]);
  if (loaded) jobDashboard = loaded;

  const homeDashboard = (
    <VaultHome profile={profile} recommendedJobs={jobDashboard.recommended} />
  );

  return (
    <WorkGraphProviders>
      <SignedInShell>
      <div className="wg-profile-root">
        <ProfileShell
          profile={profile}
          userId={sessionUser.id}
          recommendedJobs={jobDashboard.recommended}
          semanticJobMatches={semanticJobMatches}
          jobPipeline={jobDashboard.pipeline}
          liveListings={jobDashboard.liveListings}
          matchedListings={jobDashboard.matchedListings}
          listingsBySource={jobDashboard.listingsBySource}
          feedKind={jobDashboard.feedKind}
          feedDemoHint={jobDashboard.feedDemoHint}
          communityPosts={jobDashboard.communityPosts}
          catalogUpdatedAt={jobDashboard.catalogUpdatedAt ?? null}
          tailorHref={tailorHref}
          isFounder={staffRole === "founder"}
          homeDashboard={homeDashboard}
        />
        {children}
      </div>
      </SignedInShell>
    </WorkGraphProviders>
  );
}
