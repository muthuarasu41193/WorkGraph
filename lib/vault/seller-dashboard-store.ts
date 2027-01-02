/**
 * Reads behind the homepage seller dashboard, and the daily view count.
 * Server only: every call takes the service-role client, and callers pass the
 * session user's id.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { listingState } from "./listing";
import type { DashboardGuide, ViewDay } from "./seller-dashboard";

const TABLE = "vault_guide_views_daily";
const PAGE_SIZE = 1000;

type QueryError = { code?: string } | null;

/** The table or function is not there until the SQL has been run. */
function notSetUp(error: QueryError): boolean {
  return ["42P01", "42883", "PGRST202", "PGRST205"].includes(error?.code ?? "");
}

type GuideRow = {
  id: string;
  company: string | null;
  role: string | null;
  status: string;
  published_at: string | null;
  removed_at: string | null;
};

/** The seller's guides that are on sale or once were. Empty means not a seller yet. */
export async function loadSellerGuides(db: SupabaseClient, sellerId: string): Promise<DashboardGuide[]> {
  const { data, error } = await db
    .from("vault_experiences")
    .select("id, company, role, status, published_at, removed_at")
    .eq("seller_id", sellerId)
    .order("id")
    .limit(PAGE_SIZE);
  if (error) throw new Error("vault_seller_guides_read_failed");

  return ((data ?? []) as GuideRow[]).flatMap((row) => {
    const state = listingState(row);
    if (state !== "live" && state !== "hidden") return [];
    const title = [row.company, row.role].filter(Boolean).join(", ") || "Untitled guide";
    return [{ id: row.id, title, live: state === "live" && !row.removed_at }];
  });
}

/** Daily views since `since`, or `null` while views are not being counted. */
export async function loadViewDays(
  db: SupabaseClient,
  guideIds: string[],
  since: string,
): Promise<{ days: ViewDay[]; countedSince: string | null } | null> {
  const days: ViewDay[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await db
      .from(TABLE)
      .select("experience_id, day, views")
      .in("experience_id", guideIds)
      .gte("day", since)
      // A fixed order, so paging cannot repeat or skip a row.
      .order("day")
      .order("experience_id")
      .range(from, from + PAGE_SIZE - 1);
    if (notSetUp(error)) return null;
    if (error) throw new Error("vault_views_read_failed");
    const batch = (data ?? []) as Array<{ experience_id: string; day: string; views: number }>;
    days.push(...batch.map((row) => ({ experienceId: row.experience_id, day: row.day, views: row.views })));
    if (batch.length < PAGE_SIZE) break;
  }

  // The first day any guide was counted, which is when counting began.
  const { data, error } = await db.from(TABLE).select("day").order("day").limit(1);
  if (error) throw new Error("vault_views_read_failed");
  return { days, countedSince: (data as Array<{ day: string }> | null)?.[0]?.day ?? null };
}

/** Adds one view to today's count. Does nothing until the SQL has been run. */
export async function recordGuideView(db: SupabaseClient, experienceId: string): Promise<void> {
  const { error } = await db.rpc("record_vault_guide_view", { p_experience_id: experienceId });
  if (error && !notSetUp(error)) throw new Error("vault_view_write_failed");
}
