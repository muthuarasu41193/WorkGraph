/** A few matches for a search box, through the indexed search instead of the older catalogue loader. */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { RecommendedJobCard } from "../job-dashboard";
import { EMPTY_FILTERS } from "./filters";
import { toCard } from "./format";
import { searchJobs } from "./search";

const PREVIEW_MAX = 10;
const PREVIEW_PARAMS = new Set(["q", "page_size", "rank_profile", "signals"]);
const MAX_TEXT = 120;

/** True for a plain "a few jobs matching these words" request, which nothing else filters or ranks. */
export function isPreviewQuery(params: URLSearchParams): boolean {
  const size = Number(params.get("page_size"));
  return (
    Boolean(params.get("q")?.trim()) &&
    Number.isInteger(size) &&
    size >= 1 &&
    size <= PREVIEW_MAX &&
    params.get("rank_profile") === "0" &&
    params.get("signals") === "0" &&
    [...params.keys()].every((key) => PREVIEW_PARAMS.has(key))
  );
}

export async function loadPreviewCards(
  supabase: SupabaseClient,
  params: URLSearchParams,
): Promise<{ jobs: RecommendedJobCard[]; total: number } | null> {
  const q = (params.get("q") ?? "").trim().slice(0, MAX_TEXT);
  const result = await searchJobs(supabase, { ...EMPTY_FILTERS, q }, { pageSize: Number(params.get("page_size")), descriptions: "all" });
  return result.ok ? { jobs: result.jobs.map((job) => toCard(job)), total: result.total } : null;
}
