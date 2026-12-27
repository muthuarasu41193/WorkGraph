/**
 * The guide list query. Filtering, order and paging happen in the database, and
 * no paid column is read.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  isVaultDifficulty,
  isVaultResult,
  VAULT_LIST_SELECT,
  type VaultListFilters,
} from "../vault";
import { isVaultSort } from "./filters";

export const PAGE_SIZE = 24;
const PAGE_MAX = 10_000;
/** Ids travel in the request address. */
const ID_LIMIT = 150;
const SKILL_SCAN_LIMIT = 1000;

export const EXPERIENCE_BANDS = [
  { id: "0", label: "Fresher", min: 0, max: 0 },
  { id: "1-2", label: "1 to 2 years", min: 1, max: 2 },
  { id: "3-5", label: "3 to 5 years", min: 3, max: 5 },
  { id: "6-9", label: "6 to 9 years", min: 6, max: 9 },
  { id: "10+", label: "10 years or more", min: 10, max: null },
] as const;
export type ExperienceBand = (typeof EXPERIENCE_BANDS)[number]["id"];

type Params = Record<string, string | string[] | undefined>;

/** Filters and page number from an address. Unknown values are dropped. */
export function parseBrowseParams(params: Params): { filters: VaultListFilters; page: number } {
  const read = (key: string, max = 200) => {
    const value = params[key];
    return (typeof value === "string" ? value : "").trim().slice(0, max);
  };
  const filters: VaultListFilters = {};
  for (const key of ["q", "company", "role", "interview_round", "city"] as const) {
    const value = read(key, key === "city" ? 60 : 200);
    if (value) filters[key] = value;
  }
  const difficulty = read("difficulty");
  if (isVaultDifficulty(difficulty)) filters.difficulty = difficulty;
  const rounds = Number(read("rounds"));
  if (Number.isInteger(rounds) && rounds > 0 && rounds <= 100) filters.rounds = rounds;
  const result = read("result");
  if (isVaultResult(result)) filters.result = result;
  for (const key of ["date_from", "date_to"] as const) {
    const value = read(key);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) filters[key] = value;
  }
  const experience = EXPERIENCE_BANDS.find((band) => band.id === read("experience"));
  if (experience) filters.experience = experience.id;
  const price = read("price");
  if (price === "free" || price === "paid") filters.price = price;
  const sort = read("sort");
  if (isVaultSort(sort)) filters.sort = sort;
  const page = Math.floor(Number(read("page")));
  return { filters, page: page >= 1 && page <= PAGE_MAX ? page : 1 };
}

const PARAM_ORDER = [
  "q",
  "company",
  "role",
  "interview_round",
  "difficulty",
  "rounds",
  "result",
  "date_from",
  "date_to",
  "experience",
  "city",
  "price",
  "sort",
] as const;

export function browseSearchParams(filters: VaultListFilters, page = 1): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of PARAM_ORDER) {
    const value = filters[key];
    if (value !== undefined && value !== "" && value !== "relevance") params.set(key, String(value));
  }
  if (page > 1) params.set("page", String(page));
  return params;
}

/** Typed text as a LIKE pattern: its wildcards are ordinary characters. */
function contains(value: string): string {
  return `%${value.replace(/\*/g, "").replace(/[\\%_]/g, "\\$&")}%`;
}

/** A value inside an `or=()` list, where commas and brackets would end it. */
function quoted(value: string): string {
  return `"${value.replace(/[\\"]/g, "\\$&")}"`;
}

type Filterable = { eq: (column: string, value: string) => Filterable; is: (column: string, value: null) => Filterable };

/** Only guides on sale. Typed loosely: the query builder's own type is too deep to repeat. */
const liveGuides = <T>(query: T): T =>
  (query as unknown as Filterable).eq("status", "published").is("removed_at", null) as unknown as T;

/** Skill tags are a list, which the database cannot search by part of a name. */
async function skillMatches(db: SupabaseClient, q: string): Promise<string[]> {
  const { data, error } = await liveGuides(db.from("vault_experiences").select("id,skills")).limit(SKILL_SCAN_LIMIT);
  if (error) throw new Error(error.message);
  const wanted = q.toLowerCase();
  return ((data ?? []) as { id: string; skills: string[] | null }[])
    .filter((row) => (row.skills ?? []).some((skill) => skill.toLowerCase().includes(wanted)))
    .map((row) => row.id)
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
    .slice(0, ID_LIMIT);
}

export type GuidePageOptions = {
  page?: number;
  pageSize?: number;
  /** Only this seller's guides. Needs a client that can read seller_id. */
  sellerId?: string;
  /** Only these guides, for the saved list. */
  ids?: string[];
};

export async function queryGuidePage(
  db: SupabaseClient,
  filters: VaultListFilters,
  { page = 1, pageSize = PAGE_SIZE, sellerId, ids }: GuidePageOptions = {},
): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  if (ids && ids.length === 0) return { rows: [], total: 0 };
  const q = filters.q?.trim();
  const skillIds = q ? await skillMatches(db, q) : [];

  let query = liveGuides(db.from("vault_experiences").select(VAULT_LIST_SELECT, { count: "exact" }));
  if (sellerId) query = query.eq("seller_id", sellerId);
  if (ids) query = query.in("id", ids.slice(0, ID_LIMIT));
  if (q) {
    const pattern = quoted(contains(q));
    const columns = ["company", "role", "level", "interview_round"].map((column) => `${column}.ilike.${pattern}`);
    if (skillIds.length) columns.push(`id.in.(${skillIds.join(",")})`);
    query = query.or(columns.join(","));
  }
  for (const column of ["company", "role", "interview_round", "city"] as const) {
    const value = filters[column]?.trim();
    if (value) query = query.ilike(column, contains(value));
  }
  if (filters.difficulty) query = query.eq("difficulty", filters.difficulty);
  if (filters.rounds != null) query = query.eq("rounds", filters.rounds);
  if (filters.result) query = query.eq("result", filters.result);
  if (filters.date_from) query = query.gte("interview_date", filters.date_from);
  if (filters.date_to) query = query.lte("interview_date", filters.date_to);
  const band = EXPERIENCE_BANDS.find((item) => item.id === filters.experience);
  if (band) {
    query = query.gte("experience_years", band.min);
    if (band.max !== null) query = query.lte("experience_years", band.max);
  }
  if (filters.price === "free") query = query.eq("price_inr", 0);
  if (filters.price === "paid") query = query.gt("price_inr", 0);

  const newestFirst = { ascending: false, nullsFirst: false };
  if (filters.sort === "newest") query = query.order("published_at", newestFirst);
  else {
    if (filters.sort !== "freshness") {
      query = query.order("avg_rating", newestFirst).order("sales_count", newestFirst);
    }
    query = query.order("content_confirmed_at", newestFirst).order("published_at", newestFirst);
  }

  const from = (page - 1) * pageSize;
  // The id keeps the order the same from one page to the next.
  const { data, error, count } = await query.order("id").range(from, from + pageSize - 1);
  if (error) {
    // Past the last page, or a fact filter before the fact columns exist.
    if (error.code === "PGRST103" || error.code === "42703") return { rows: [], total: 0 };
    throw new Error(error.message);
  }
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  return { rows, total: count ?? rows.length };
}

export type GuideFacets = { total: number; interviewRounds: string[]; roundCounts: number[] };

/** The choices the filters offer, from public columns. */
export async function queryGuideFacets(db: SupabaseClient): Promise<GuideFacets> {
  const { data, error, count } = await liveGuides(
    db.from("vault_experiences").select("interview_round,rounds", { count: "exact" }),
  ).limit(SKILL_SCAN_LIMIT);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { interview_round: string | null; rounds: number | null }[];
  return {
    total: count ?? rows.length,
    interviewRounds: [...new Set(rows.flatMap((row) => row.interview_round?.trim() || []))].sort((a, b) =>
      a.localeCompare(b),
    ),
    roundCounts: [...new Set(rows.flatMap((row) => row.rounds ?? []))].sort((a, b) => a - b),
  };
}
