/** One search for whoever is looking: their skills for the match, their tracker for "hide applied". */
import "server-only";
import { cookies } from "next/headers";

import { listApplicationsForUser } from "@/lib/applications-server";
import { loadUserProfile } from "@/lib/load-profile";
import { createServerSupabaseClient } from "@/lib/supabase";

import type { JobFilters } from "./filters";
import { searchJobs } from "./search";
import type { SearchResult } from "./types";

export type Viewer = { userId: string | null; profile: Awaited<ReturnType<typeof loadUserProfile>> | null };
export type AppliedRef = { company: string; role: string; job_url: string | null };

export async function loadViewer(userId: string | null): Promise<Viewer> {
  return { userId, profile: userId ? await loadUserProfile(userId) : null };
}

export async function loadApplications(userId: string | null): Promise<AppliedRef[]> {
  if (!userId) return [];
  try {
    const rows = await listApplicationsForUser();
    // A saved job sits in the tracker too, but it has not been applied for.
    return rows
      .filter((row) => row.status !== "saved")
      .map((row) => ({ company: row.company, role: row.role, job_url: row.job_url }));
  } catch (error) {
    console.warn("[jobs-search] could not read the application tracker:", error instanceof Error ? error.name : "unknown");
    return [];
  }
}

export async function searchForViewer(filters: JobFilters, viewer: Viewer, applications: AppliedRef[]): Promise<SearchResult> {
  const supabase = createServerSupabaseClient(await cookies());
  return searchJobs(supabase, filters, {
    skills: viewer.profile?.skills ?? [],
    headline: viewer.profile?.headline,
    summary: viewer.profile?.summary,
    excludeUrls: filters.hideApplied ? applications.map((row) => row.job_url).filter((url): url is string => Boolean(url)) : [],
  });
}
