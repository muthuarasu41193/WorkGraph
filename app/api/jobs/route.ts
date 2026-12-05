import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser } from "../../../lib/auth/session-server";
import { MISSING_GAPS_SHOWN } from "../../../lib/job-feed";
import { attachMissingSkillsToJobs } from "../../../lib/job-requirements";
import { LIVE_JOBS_CLIENT_FILTER_CAP, LIVE_JOBS_MAX_API_PAGE_SIZE, loadLiveJobCardsPage } from "../../../lib/jobs-catalog";
import { loadUserProfile } from "../../../lib/load-profile";
import { loadPreferenceFeedPage, shouldApplyPreferences } from "../../../lib/preferences/feed";
import { loadJobPreferences } from "../../../lib/preferences/store";
import { resolveAuthenticatedUserId } from "../../../lib/security/session-identity";
import { createServerSupabaseClient } from "../../../lib/supabase";
import { parseJobSearchQuery } from "../../../lib/validation";

export const dynamic = "force-dynamic";

/**
 * The next page of a preference-filtered feed. Preferences and profile come from the
 * session only. Returns null when they do not apply, so the catalogue path answers.
 */
async function preferencePage(request: Request, searchParams: URLSearchParams) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  if (!userId) return null;
  const parsed = parseJobSearchQuery(searchParams);
  const prefs = await loadJobPreferences(userId);
  if (!prefs || !shouldApplyPreferences({ prefs, params: searchParams, filters: parsed.filters })) return null;

  const profile = await loadUserProfile(userId);
  const skills = profile?.skills ?? [];
  const pageSize = Math.min(LIVE_JOBS_MAX_API_PAGE_SIZE, parsed.pageSize);
  const sort = searchParams.get("sort") === "match" && skills.length > 0 ? "match" : "newest";
  const { jobs, total, hasMore } = await loadPreferenceFeedPage(createServerSupabaseClient(await cookies()), {
    prefs,
    profile: { skills, headline: profile?.headline, summary: profile?.summary },
    sort,
    page: parsed.page,
    pageSize,
  });
  if (jobs === null) return null;

  return NextResponse.json(
    {
      ok: true,
      jobs: attachMissingSkillsToJobs(jobs, skills, MISSING_GAPS_SHOWN),
      total,
      page: parsed.page,
      page_size: pageSize,
      has_more: hasMore,
      filtered: true,
      ranked: sort === "match",
      loaded: jobs.length,
      source: "live",
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * Paginated live jobs for the profile Jobs tab (supports search + filter query params).
 * GET /api/jobs?page=1&page_size=100&q=engineer&src=greenhouse,lever
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("prefs") === "1") {
    const preferred = await preferencePage(request, searchParams);
    if (preferred) return preferred;
  }
  const parsed = parseJobSearchQuery(searchParams);
  const pageSizeCap = parsed.rankByProfile ? LIVE_JOBS_MAX_API_PAGE_SIZE : LIVE_JOBS_CLIENT_FILTER_CAP;
  const pageSize = Math.min(pageSizeCap, parsed.pageSize);
  const page = parsed.page;

  const supabase = createServerSupabaseClient(await cookies());
  const { jobs, total, hasMore, filtered, ranked } = await loadLiveJobCardsPage(supabase, parsed.profileSkills, {
    page,
    pageSize,
    filters: parsed.filters,
    rankByProfile: parsed.rankByProfile,
    includeHiringSignals: searchParams.get("signals") !== "0",
    profile: {
      skills: parsed.profileSkills,
      headline: parsed.profileHeadline,
      summary: parsed.profileSummary,
    },
  });

  if (jobs === null) {
    return NextResponse.json(
      {
        ok: false,
        jobs: [],
        total: 0,
        page,
        page_size: pageSize,
        has_more: false,
        filtered,
        source: "query_failed",
        error: "Could not load jobs from Supabase",
      },
      { status: 503 }
    );
  }

  const pageJobs =
    jobs.length <= LIVE_JOBS_MAX_API_PAGE_SIZE
      ? attachMissingSkillsToJobs(jobs, parsed.profileSkills)
      : jobs;

  return NextResponse.json({
    ok: true,
    jobs: pageJobs,
    total,
    page,
    page_size: pageSize,
    has_more: hasMore,
    filtered,
    ranked: Boolean(ranked),
    loaded: jobs.length,
    source: "live",
  });
}
