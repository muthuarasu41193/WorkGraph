import type { RecommendedJobCard } from "../job-dashboard";
import { hasActivePreferences, type StoredPreferences } from "./normalize";

export type PreferencePageResult = {
  status: number;
  body: {
    ok: boolean;
    error?: string;
    jobs?: RecommendedJobCard[];
    total?: number;
    hasMore?: boolean;
  };
};

const FAILED = "Could not load more roles that match your preferences.";

/**
 * A next page for a list that is already filtered. When the preferences cannot be applied
 * it answers with an error and never with unfiltered jobs, which would be mixed into the list.
 */
export async function handlePreferencePage(input: {
  userId: string | null;
  allowed: boolean;
  prefs: StoredPreferences | null;
  loadPage: (prefs: StoredPreferences) => Promise<{ jobs: RecommendedJobCard[] | null; total: number; hasMore: boolean }>;
}): Promise<PreferencePageResult> {
  if (!input.userId) return { status: 401, body: { ok: false, error: "Sign in to see jobs filtered by your preferences." } };
  if (!input.allowed) return { status: 429, body: { ok: false, error: "Too many requests. Try again in a minute." } };
  if (!input.prefs || !hasActivePreferences(input.prefs)) return { status: 409, body: { ok: false, error: FAILED } };
  const page = await input.loadPage(input.prefs);
  if (page.jobs === null) return { status: 503, body: { ok: false, error: FAILED } };
  return { status: 200, body: { ok: true, jobs: page.jobs, total: page.total, hasMore: page.hasMore } };
}
