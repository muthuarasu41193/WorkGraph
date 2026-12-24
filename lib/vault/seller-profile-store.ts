/**
 * The seller's public page settings. Server only: pass the service-role client.
 * Reads work before the SQL is run; the page then reads as "not ready".
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { cleanDisplayName, displayNameProblem } from "./display-name";

const TABLE = "vault_seller_profiles";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SellerProfile = { displayName: string; showPage: boolean; publicId: string };

type Row = { seller_id: string; public_id: string; display_name: string; show_page: boolean; hidden_at: string | null };

const COLUMNS = "seller_id, public_id, display_name, show_page, hidden_at";
const isMissingTable = (code?: string) => code === "42P01" || code === "PGRST205";

export async function loadSellerProfile(
  db: SupabaseClient,
  sellerId: string,
): Promise<{ ready: boolean; profile: SellerProfile | null }> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq("seller_id", sellerId).maybeSingle();
  if (error) {
    if (isMissingTable(error.code)) return { ready: false, profile: null };
    throw new Error("vault_seller_profile_read_failed");
  }
  if (!data) return { ready: true, profile: null };
  const row = data as Row;
  return {
    ready: true,
    profile: { displayName: row.display_name, showPage: row.show_page === true, publicId: row.public_id },
  };
}

/**
 * Returns the page id, or null when an empty name with the page off removed the
 * row. A page that was taken down keeps its row, so it stays down.
 */
export async function saveSellerProfile(
  db: SupabaseClient,
  sellerId: string,
  profile: { displayName: string; showPage: boolean },
): Promise<string | null> {
  if (!profile.displayName && !profile.showPage) {
    const { error } = await db.from(TABLE).delete().eq("seller_id", sellerId).is("hidden_at", null);
    if (error) throw new Error("vault_seller_profile_write_failed");
    return null;
  }
  const { data, error } = await db
    .from(TABLE)
    .upsert(
      {
        seller_id: sellerId,
        display_name: profile.displayName,
        show_page: profile.showPage,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "seller_id" },
    )
    .select("public_id")
    .single();
  if (error) throw new Error("vault_seller_profile_write_failed");
  return (data as { public_id: string }).public_id;
}

/** Who a public page address belongs to, or null when there is no page to show. */
export async function publicSeller(
  db: SupabaseClient,
  publicId: string,
): Promise<{ sellerId: string; name: string } | null> {
  if (!UUID.test(publicId)) return null;
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq("public_id", publicId).maybeSingle();
  if (error) {
    if (isMissingTable(error.code)) return null;
    throw new Error("vault_seller_profile_read_failed");
  }
  const row = data as Row | null;
  if (!row || row.show_page !== true || row.hidden_at || displayNameProblem(row.display_name)) return null;
  return { sellerId: row.seller_id, name: cleanDisplayName(row.display_name) };
}
