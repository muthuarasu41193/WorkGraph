/**
 * Catalog fetch for alert matching — one search per alert, the same one /jobs runs.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

import { searchJobRows } from "@/lib/jobs-search/search";

import type { AlertCatalogFetch } from "./match";
import { ALERT_MATCH_LIMIT } from "./match";

/** Pull a modest pool (enough to score down to 10 matches) posted since `since`. */
export function createAlertCatalogFetch(supabase: SupabaseClient): AlertCatalogFetch {
  return async (filters, since) => {
    const rows = await searchJobRows(supabase, filters);
    return rows.filter((row) => Boolean(row.posted_at) && new Date(row.posted_at as string).getTime() >= since.getTime());
  };
}

export { ALERT_MATCH_LIMIT };
