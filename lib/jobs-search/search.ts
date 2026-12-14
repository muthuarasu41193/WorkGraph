/**
 * Runs search_jobs and turns its rows into what the jobs page shows. Server side.
 * The database does all filtering; nothing is removed here.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { JobRow } from "../job-dashboard";
import { rankJobRows, scoreJobRow, type ProfileMatchInput } from "../job-match";
import { experienceYears } from "../job-sections";
import { extractJobSkills } from "../job-requirements";
import { toRpcPayload, type JobFilters, type JobType, type Level, type WorkMode } from "./filters";
import type { JobFacets, JobItem, SearchResult } from "./types";

export const PAGE_SIZE = 25;
/** Best match re-ranks this many of the closest postings with the full profile scorer. */
const MATCH_WINDOW = 100;
const MISSING_SHOWN = 6;

export type RpcJob = {
  id: string;
  title: string;
  company: string;
  company_key: string;
  location: string;
  city: string | null;
  countries: string[];
  work_mode: WorkMode | null;
  job_type: JobType | null;
  experience_level: Level | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: "year" | "hour" | null;
  mentions_visa: boolean;
  /** Absent until the years migration has run. */
  years_required?: number | null;
  direct_employer: boolean;
  apply_url: string;
  posted_at: string | null;
  source: string;
  description: string;
  company_domain: string | null;
  logo_url: string | null;
  company_industries?: string[] | null;
};

type RpcResult = { total: number; jobs: RpcJob[]; facets: JobFacets };

const asRow = (job: RpcJob) => ({ ...job, external_id: job.id, kind: "listing", classification: null, is_community: false }) as unknown as JobRow;

export function toItem(job: RpcJob, profile: ProfileMatchInput): JobItem {
  const hasSkills = profile.skills.length > 0;
  const scored = hasSkills ? scoreJobRow(asRow(job), profile) : null;
  const matched = scored?.matchedSkills ?? [];
  const missing = hasSkills
    ? extractJobSkills(job.title, job.description)
        .filter((skill) => !matched.includes(skill))
        .slice(0, MISSING_SHOWN)
    : [];
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    companyKey: job.company_key,
    location: job.location,
    city: job.city,
    countries: job.countries,
    workMode: job.work_mode,
    jobType: job.job_type,
    level: job.experience_level,
    years: job.years_required ?? experienceYears(job.description),
    salary:
      job.salary_max != null && job.salary_min != null && job.salary_currency
        ? { min: Number(job.salary_min), max: Number(job.salary_max), currency: job.salary_currency, period: job.salary_period ?? "year" }
        : null,
    visa: job.mentions_visa,
    direct: job.direct_employer,
    applyUrl: job.apply_url,
    postedAt: job.posted_at,
    source: job.source,
    description: job.description,
    companyDomain: job.company_domain,
    logoUrl: job.logo_url,
    companyIndustries: job.company_industries ?? [],
    matchPercent: scored ? scored.matchPercent : null,
    matchedSkills: matched,
    missingSkills: missing,
  };
}

/** Matching postings as plain rows, for saved alerts. Newest first, at most 100. */
export async function searchJobRows(supabase: SupabaseClient, filters: JobFilters): Promise<JobRow[]> {
  const payload = toRpcPayload({ ...filters, sort: "newest", page: 1 }, { pageSize: 100 });
  const { data, error } = await supabase.rpc("search_jobs", { f: payload });
  if (error || !data) {
    console.warn("[jobs-search] search_jobs failed for an alert:", error?.code);
    return [];
  }
  return (data as RpcResult).jobs.map(asRow);
}

export async function searchJobs(
  supabase: SupabaseClient,
  filters: JobFilters,
  options: {
    skills?: string[];
    headline?: string | null;
    summary?: string | null;
    excludeUrls?: string[];
    pageSize?: number;
    /** Descriptions are most of a page's weight, so by default only the first card (the one shown open) carries one. */
    descriptions?: "first" | "all";
  },
): Promise<SearchResult> {
  const skills = (options.skills ?? []).map((skill) => skill.trim()).filter(Boolean).slice(0, 30);
  const profile: ProfileMatchInput = { skills, headline: options.headline, summary: options.summary };
  const pageSize = options.pageSize ?? PAGE_SIZE;
  const offset = (filters.page - 1) * pageSize;
  const rerank = filters.sort === "match" && skills.length > 0 && offset < MATCH_WINDOW;
  const payload = toRpcPayload(filters, { pageSize, skills, excludeUrls: options.excludeUrls });
  if (rerank) Object.assign(payload, { limit: MATCH_WINDOW, offset: 0 });

  const { data, error } = await supabase.rpc("search_jobs", { f: payload });
  if (error || !data) {
    console.warn("[jobs-search] search_jobs failed:", error?.code);
    return { ok: false, reason: error?.code === "PGRST202" || error?.code === "42883" ? "not_ready" : "failed" };
  }
  const result = data as RpcResult;
  let rows = result.jobs;
  if (rerank) {
    const byId = new Map(rows.map((row) => [row.id, row]));
    rows = rankJobRows(rows.map(asRow), profile, { minScore: Number.NEGATIVE_INFINITY })
      .map((ranked) => byId.get(ranked.external_id) as RpcJob)
      .slice(offset, offset + pageSize);
  }
  return {
    ok: true,
    jobs: rows.map((row, index) => {
      const item = toItem(row, profile);
      return options.descriptions === "all" || index === 0 ? item : { ...item, description: null };
    }),
    total: result.total,
    facets: result.facets,
    page: filters.page,
    pageSize,
  };
}
