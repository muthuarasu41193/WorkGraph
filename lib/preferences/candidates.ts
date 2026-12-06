/**
 * Narrows the catalogue query before `jobMatchesPreferences` runs in memory.
 * Each filter is deliberately wider than the in-memory rule, and none reads
 * `description`: that scan timed out on the live catalogue.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { JobRow } from "../job-dashboard";
import { titleFamilyOf, titleFamilyTerms } from "../job-match";
import {
  fetchLiveJobsCatalog,
  JOB_SELECT_COLUMNS,
  LIVE_JOBS_FETCH_PAGE_SIZE,
  REMOTE_FEED_SOURCES,
} from "../jobs-catalog";
import { locationTerms } from "./filter";
import type { StoredPreferences } from "./normalize";

const CANDIDATE_CAP = 5000;
const REMOTE_WORDS = ["remote", "work from home", "wfh"];

/** PostgREST filter syntax and LIKE wildcards are removed from anything a person typed. */
function clean(value: string): string {
  return value.replace(/[%_,()"\\*]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function ilike(columns: readonly string[], terms: readonly string[]): string[] {
  const unique = [...new Set(terms.map(clean).filter(Boolean))];
  return unique.flatMap((term) => columns.map((column) => `${column}.ilike."%${term}%"`));
}

/** The longest word is in every text that holds all the words, in any order. */
function longestWord(text: string): string {
  const words = clean(text).split(/[^a-z0-9+#]+/).filter(Boolean);
  return words.reduce((best, word) => (word.length > best.length ? word : best), "");
}

function roleTerms(role: string): string[] {
  const longest = longestWord(role);
  const family = titleFamilyOf(role);
  return [longest, ...(family ? titleFamilyTerms(family) : [])];
}

function locationParts(prefs: StoredPreferences): string[] {
  const mode = prefs.locationMode;
  const places = (prefs.preferredLocations ?? []).flatMap(locationTerms);
  const remote = [
    ...ilike(["location", "title"], REMOTE_WORDS),
    ...REMOTE_FEED_SOURCES.map((source) => `source.eq.${source}`),
  ];
  if (places.length > 0) {
    // One word per place: punctuation in "Pune (Hinjewadi)" would otherwise change the pattern.
    const named = ilike(["location"], places.map(longestWord));
    return mode === "hybrid" || mode === "onsite" ? named : [...named, ...remote];
  }
  if (mode === "remote") return remote;
  if (mode === "hybrid") return ilike(["location", "title"], ["hybrid"]);
  return [];
}

export function candidateOrFilters(prefs: StoredPreferences): { title: string | null; location: string | null } {
  const title = ilike(["title"], (prefs.targetRoles ?? []).flatMap(roleTerms));
  const location = locationParts(prefs);
  return {
    title: title.length > 0 ? title.join(",") : null,
    location: location.length > 0 ? location.join(",") : null,
  };
}

/** Newest first, at most 5000. A failed narrowed query falls back to the plain catalogue. */
export async function loadPreferenceCandidates(
  supabase: SupabaseClient,
  prefs: StoredPreferences,
): Promise<JobRow[] | null> {
  const { title, location } = candidateOrFilters(prefs);
  const rows: JobRow[] = [];
  while (rows.length < CANDIDATE_CAP) {
    let query = supabase.from("jobs").select(JOB_SELECT_COLUMNS).eq("is_community", false);
    if (title) query = query.or(title);
    if (location) query = query.or(location);
    const size = Math.min(LIVE_JOBS_FETCH_PAGE_SIZE, CANDIDATE_CAP - rows.length);
    const { data, error } = await query
      .order("posted_at", { ascending: false })
      .range(rows.length, rows.length + size - 1);
    if (error) {
      console.warn("[preferences] candidate query error:", error.code);
      return (await fetchLiveJobsCatalog(supabase, { maxRows: CANDIDATE_CAP })).rows;
    }
    rows.push(...((data ?? []) as JobRow[]));
    if ((data?.length ?? 0) < size) break;
  }
  return rows;
}
