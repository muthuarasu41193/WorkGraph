import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser } from "../../../lib/auth/session-server";
import { MISSING_GAPS_SHOWN } from "../../../lib/job-feed";
import { attachMissingSkillsToJobs } from "../../../lib/job-requirements";
import { LIVE_JOBS_CLIENT_FILTER_CAP, LIVE_JOBS_MAX_API_PAGE_SIZE, loadLiveJobCardsPage } from "../../../lib/jobs-catalog";
import { isPreviewQuery, loadPreviewCards } from "../../../lib/jobs-search/preview";
import { loadUserProfile } from "../../../lib/load-profile";
import { checkRateLimit } from "../../../lib/hidden-opportunities/rate-limit";
import { loadPreferenceFeedPage, shouldApplyPreferences } from "../../../lib/preferences/feed";
import { handlePreferencePage } from "../../../lib/preferences/page-handler";
import { loadJobPreferences } from "../../../lib/preferences/store";
import { resolveAuthenticatedUserId } from "../../../lib/security/session-identity";
import { createServerSupabaseClient } from "../../../lib/supabase";
import { parseJobSearchQuery } from "../../../lib/validation";

export const dynamic = "force-dynamic";

/** Each next page rescans up to 5000 rows, so one person gets a modest number per minute. */
const PREFERENCE_PAGE_LIMIT = 30;
const PREFERENCE_PAGE_WINDOW_MS = 60_000;

/**
 * The next page of a preference-filtered feed. Preferences and profile come from the
 * session only. When they cannot be applied this answers with an error, never with
 * unfiltered jobs that would be appended to a list the person sees as filtered.
 */
async function preferencePage(request: Request, searchParams: URLSearchParams) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const parsed = parseJobSearchQuery(searchParams);
  const allowed = userId
    ? checkRateLimit(`jobs-prefs:${userId}`, { limit: PREFERENCE_PAGE_LIMIT, windowMs: PREFERENCE_PAGE_WINDOW_MS }).allowed
    : true;
  const stored = userId && allowed ? await loadJobPreferences(userId) : null;
  const prefs = shouldApplyPreferences({ prefs: stored, params: searchParams, filters: parsed.filters }) ? stored : null;
  const pageSize = Math.min(LIVE_JOBS_MAX_API_PAGE_SIZE, parsed.pageSize);
  let skills: string[] = [];

  const result = await handlePreferencePage({
    userId,
    allowed,
    prefs,
    loadPage: async (active) => {
      const profile = await loadUserProfile(userId as string);
      skills = profile?.skills ?? [];
      return loadPreferenceFeedPage(createServerSupabaseClient(await cookies()), {
        prefs: active,
        profile: { skills, headline: profile?.headline, summary: profile?.summary },
        sort: searchParams.get("sort") === "match" && skills.length > 0 ? "match" : "newest",
        page: parsed.page,
        pageSize,
      });
    },
  });

  const headers = { "Cache-Control": "private, no-store" };
  if (!result.body.ok || !result.body.jobs) return NextResponse.json(result.body, { status: result.status, headers });
  return NextResponse.json(
    {
      ok: true,
      jobs: attachMissingSkillsToJobs(result.body.jobs, skills, MISSING_GAPS_SHOWN),
      total: result.body.total,
      page: parsed.page,
      page_size: pageSize,
      has_more: result.body.hasMore,
      filtered: true,
      ranked: searchParams.get("sort") === "match" && skills.length > 0,
      loaded: result.body.jobs.length,
      source: "live",
    },
    { headers },
  );
}

/** The home, onboarding and command-palette boxes ask for a handful of matches while someone types. */
async function previewResponse(searchParams: URLSearchParams) {
  const supabase = createServerSupabaseClient(await cookies());
  const preview = await loadPreviewCards(supabase, searchParams);
  if (!preview) {
    return NextResponse.json({ ok: false, jobs: [], total: 0, error: "Could not load jobs from Supabase" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, ...preview, source: "live" });
}

/**
 * Paginated live jobs for the profile Jobs tab (supports search + filter query params).
 * GET /api/jobs?page=1&page_size=100&q=engineer&src=greenhouse,lever
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("prefs") === "1") return preferencePage(request, searchParams);
  if (isPreviewQuery(searchParams)) return previewResponse(searchParams);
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
