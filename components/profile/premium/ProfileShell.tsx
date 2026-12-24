"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import type { FeedDemoHint, JobPipelineCounts, RecommendedJobCard } from "../../../lib/job-dashboard";
import DashboardHydrator from "../../dashboard/DashboardHydrator";
import { LegalNav } from "@/components/legal/LegalDocument";
import { resolveDashboardRouteFromSearchParams, type DashboardRouteId } from "@/lib/dashboard-routes";
import { useProfileNavStore } from "@/stores/profile-nav-store";
import "../../dashboard/layout/dashboard-layout.css";
import DashboardSectionSkeleton from "../../dashboard/DashboardSectionSkeleton";
import { DashboardProvider } from "../../dashboard/DashboardProvider";
import DashboardViewRouter from "../../dashboard/sections/DashboardViewRouter";
import ProfileSaveStatus from "../ProfileSaveStatus";
import { PageContainer, type PageWidth } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { useDashboardNavigation } from "@/hooks/use-dashboard-navigation";
import ProfileHero from "./ProfileHero";
import ProfileSkills from "./ProfileSkills";
import { JobPreferencesForm } from "@/components/preferences/JobPreferencesForm";
import ProfileExperience from "./ProfileExperience";
import ProfileEducation from "./ProfileEducation";
import ResumeAnalyzer from "@/app/(dashboard)/profile/components/ResumeAnalyzer";
import type { JobMatchPreviewExt } from "./job-match-utils";
import { workgraphApiEnabled } from "../../../lib/workgraph-api";
import type { Profile } from "../../../lib/types";
import { CoverLetterSection } from "@/components/cover-letters/CoverLetterSection";

const ProfileJobsView = dynamic(() => import("../ProfileJobsView"), {
  loading: () => <DashboardSectionSkeleton />,
  ssr: false,
});

const HiddenJobsSection = dynamic(() => import("../../dashboard/sections/HiddenJobsSection"), {
  loading: () => <DashboardSectionSkeleton />,
  ssr: false,
});

const ApplicationsTracker = dynamic(() => import("../../applications/ApplicationsTracker"), {
  loading: () => <DashboardSectionSkeleton />,
  ssr: false,
});

const ResumeIntelligenceSection = dynamic(
  () => import("../../talent-intelligence/ResumeIntelligenceSection"),
  {
    loading: () => <DashboardSectionSkeleton />,
    ssr: false,
  },
);

const SettingsSection = dynamic(() => import("../../settings/SettingsSection"), {
  loading: () => <DashboardSectionSkeleton />,
  ssr: false,
});

export type ProfileShellProps = {
  profile: Profile;
  userId: string;
  homeDashboard: ReactNode;
  recommendedJobs?: RecommendedJobCard[];
  communityPosts?: RecommendedJobCard[];
  semanticJobMatches?: JobMatchPreviewExt[] | null;
  jobPipeline?: JobPipelineCounts;
  liveListings?: number;
  matchedListings?: number;
  listingsBySource?: Partial<Record<string, number>>;
  feedKind?: "live" | "demo";
  feedDemoHint?: FeedDemoHint | null;
  catalogUpdatedAt?: string | null;
  tailorHref?: string | null;
  isFounder?: boolean;
};

/** Views that differ from the default page width. */
const VIEW_WIDTHS: Partial<Record<DashboardRouteId, PageWidth>> = {
  jobs: "wide",
  applications: "wide",
  settings: "reading",
};

function ProfileShellInner({
  profile,
  userId,
  homeDashboard,
  recommendedJobs = [],
  communityPosts = [],
  semanticJobMatches,
  jobPipeline,
  liveListings = 0,
  matchedListings = 0,
  listingsBySource = {},
  feedKind = "live",
  feedDemoHint,
  catalogUpdatedAt = null,
  tailorHref = null,
  isFounder = false,
}: ProfileShellProps) {
  const wgEnabled = workgraphApiEnabled();
  const { activeRoute } = useDashboardNavigation();
  const atsJobs = useMemo(
    () => recommendedJobs.filter((j) => !j.isCommunity),
    [recommendedJobs],
  );

  const dashboardValue = useMemo(
    () => ({
      profile,
      userId,
      recommendedJobs,
      communityPosts,
      semanticJobMatches: semanticJobMatches ?? null,
      jobPipeline: jobPipeline ?? { applied: 0, interview: 0, offers: 0, saved: 0 },
      liveListings,
      listingsBySource,
      feedKind,
      feedDemoHint,
    }),
    [
      profile,
      userId,
      recommendedJobs,
      communityPosts,
      semanticJobMatches,
      jobPipeline,
      liveListings,
      listingsBySource,
      feedKind,
      feedDemoHint,
    ],
  );

  const sections = useMemo(
    () => ({
      home: homeDashboard,
      applications: (
        <div className="space-y-6">
          <PageHeader
            title="Application Intelligence"
            description="Track every opportunity and maximize your response rate."
          />
          <ApplicationsTracker userId={userId} />
        </div>
      ),
      jobs: (
        <ProfileJobsView
          jobs={atsJobs.length ? atsJobs : recommendedJobs}
          skillHints={profile.skills}
          profileHeadline={profile.headline}
          profileSummary={profile.summary}
          feedKind={feedKind}
          feedDemoHint={feedDemoHint}
          liveListings={liveListings}
          matchedListings={matchedListings}
          jobPipeline={jobPipeline ?? { applied: 0, interview: 0, offers: 0, saved: 0 }}
          profileCompleteness={profile.profile_completeness ?? 0}
          hasResume={Boolean(profile.resume_raw_text && profile.resume_raw_text.length >= 120)}
          catalogUpdatedAt={catalogUpdatedAt}
          tailorHref={tailorHref}
        />
      ),
      "hidden-jobs": <HiddenJobsSection />,
      profile: (
        <div className="space-y-6">
          <PageHeader
            title="Your Profile"
            description="Keep your skills, experience, and resume data accurate for better AI matching."
          />
          <ProfileHero profile={profile} userId={userId} />
          <ProfileSkills userId={userId} initialSkills={profile.skills} />
          <JobPreferencesForm />
          <ProfileExperience userId={userId} experience={profile.work_experience} />
          <ProfileEducation
            userId={userId}
            education={profile.education}
            certifications={profile.certifications}
          />
          <ResumeAnalyzer />
        </div>
      ),
      "resume-intelligence": (
        <div className="space-y-6">
          <PageHeader
            title="Your resume check"
            description="Compare your genuine experience against any job. See what fits, what is missing and what to change. Nothing is made up."
          />
          <ResumeIntelligenceSection
            hasResume={Boolean(profile.resume_raw_text && profile.resume_raw_text.length >= 120)}
          />
        </div>
      ),
      "cover-letters": (
        <div className="space-y-6">
          <PageHeader
            title="Cover Letters"
            description="Write a letter from your resume, edit it, and download it as PDF, Word or text."
          />
          <CoverLetterSection
            hasResume={Boolean(profile.resume_raw_text && profile.resume_raw_text.length >= 120)}
            contact={{
              name: profile.full_name ?? "",
              email: profile.email ?? "",
              phone: profile.phone ?? "",
              location: profile.location ?? "",
              link: profile.linkedin_url ?? "",
            }}
          />
        </div>
      ),
      settings: (
        <SettingsSection
          subscriptionTier={profile.subscription_tier ?? null}
          subscriptionExpiresAt={profile.subscription_expires_at ?? null}
          isFounder={isFounder}
        />
      ),
    }),
    [
      homeDashboard,
      isFounder,
      profile,
      userId,
      atsJobs,
      recommendedJobs,
      feedDemoHint,
      jobPipeline,
      feedKind,
      feedDemoHint,
      liveListings,
      matchedListings,
      catalogUpdatedAt,
      tailorHref,
    ],
  );

  // Sidebar links change ?view= without remounting, so follow the address.
  const search = useSearchParams().toString();
  useEffect(() => {
    useProfileNavStore.getState().setActiveRoute(resolveDashboardRouteFromSearchParams(new URLSearchParams(search)));
  }, [search]);

  return (
    <DashboardProvider value={dashboardValue}>
      {wgEnabled ? <DashboardHydrator /> : null}
      <div className="wg-dash-root">
        <PageContainer width={VIEW_WIDTHS[activeRoute] ?? "default"} gap="none" className="py-6">
          <DashboardViewRouter sections={sections} />
          <div className="mt-[var(--space-7)] border-t border-hairline pt-[var(--space-4)] md:hidden">
            <LegalNav />
          </div>
        </PageContainer>
      </div>
      <ProfileSaveStatus />
    </DashboardProvider>
  );
}

export default function ProfileShell(props: ProfileShellProps) {
  return (
    <div className="wg-profile-app">
      <ProfileShellInner {...props} />
    </div>
  );
}
