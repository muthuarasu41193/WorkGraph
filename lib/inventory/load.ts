/**
 * Server-only read of the public jobs catalogue for /admin/inventory.
 * jobs holds no user data; descriptions are never selected.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { InventoryRow } from "./counts";

const COLUMNS = "id, source, external_id, title, location, posted_at";

export type InventoryLoad = { status: "ok" | "partial" | "unavailable"; rows: InventoryRow[] };

export async function loadInventoryRows(
  client: SupabaseClient | null,
  options: { pageSize?: number; maxRows?: number } = {},
): Promise<InventoryLoad> {
  const unavailable: InventoryLoad = { status: "unavailable", rows: [] };
  if (!client) return unavailable;

  const pageSize = options.pageSize ?? 1000;
  const maxRows = options.maxRows ?? 200_000;
  const rows: InventoryRow[] = [];
  let lastId = 0;

  // Stops on an empty page, not a short one: the server may cap below pageSize.
  while (rows.length < maxRows) {
    const { data, error } = await client
      .from("jobs")
      .select(COLUMNS)
      .eq("is_community", false)
      .gt("id", lastId)
      .order("id", { ascending: true })
      .limit(Math.min(pageSize, maxRows - rows.length));

    if (error || !data) {
      console.warn("[inventory] jobs select failed:", error?.message);
      return unavailable;
    }
    if (data.length === 0) return { status: "ok", rows };

    for (const { id, ...row } of data as Array<InventoryRow & { id: number }>) {
      rows.push(row);
      lastId = id;
    }
  }
  return { status: "partial", rows };
}
