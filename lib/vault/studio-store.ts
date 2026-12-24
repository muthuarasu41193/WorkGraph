/**
 * Reads behind the guide studio. Both work before the studio SQL is run: the new
 * columns read as "not ready", and a seller whose record cannot be read gets the
 * ordinary price band.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { logRouteError } from "../security/log";
import { VAULT_STUDIO_COLUMNS } from "./guide-body";
import { isGuideType, isProvenSeller, type GuideType, type SellerStats } from "./price-bands";

export type StudioFields = { guideType: GuideType; summary: string };

export const DEFAULT_STUDIO_FIELDS: StudioFields = { guideType: "full_guide", summary: "" };

/** Postgres "no such column", or the API not knowing the column yet. */
export function isMissingColumn(error: { code?: string }): boolean {
  return error.code === "42703" || error.code === "PGRST204";
}

/**
 * The guide type and free summary for rows the viewer may already see.
 * `ready` is false while the columns are missing. Other errors throw, so a price
 * check never falls back to the wrong band.
 */
export async function loadStudioFields(
  db: SupabaseClient,
  ids: string[],
): Promise<{ ready: boolean; byId: Map<string, StudioFields> }> {
  const byId = new Map<string, StudioFields>();
  for (let start = 0; start < ids.length; start += 100) {
    const { data, error } = await db
      .from("vault_experiences")
      .select(["id", ...VAULT_STUDIO_COLUMNS].join(","))
      .in("id", ids.slice(start, start + 100));
    if (error) {
      if (isMissingColumn(error)) return { ready: false, byId };
      throw new Error(error.message);
    }
    for (const row of (data ?? []) as unknown as Record<string, unknown>[]) {
      byId.set(String(row.id), {
        guideType: isGuideType(row.guide_type) ? row.guide_type : "full_guide",
        summary: String(row.preview_summary ?? ""),
      });
    }
  }
  return { ready: true, byId };
}

/** For display: the same, but a failed read just means no studio fields. */
export async function readStudioFields(db: SupabaseClient, ids: string[]) {
  try {
    return await loadStudioFields(db, ids);
  } catch (error) {
    logRouteError("vault/studio-fields", error);
    return { ready: false, byId: new Map<string, StudioFields>() };
  }
}

/** True when the column check itself works, for a seller who has no draft yet. */
export async function studioReady(db: SupabaseClient): Promise<boolean> {
  const { error } = await db.from("vault_experiences").select(VAULT_STUDIO_COLUMNS.join(",")).limit(1);
  return !error;
}

/**
 * Verified paid sales, less refunds, and the rating those buyers gave. Needs the
 * service role. Mirrors vault_seller_is_proven in the database.
 */
export async function loadSellerStats(admin: SupabaseClient | null, sellerId: string): Promise<SellerStats> {
  const none: SellerStats = { verifiedSales: 0, ratings: 0, rating: null };
  if (!admin) return none;

  const guides = await admin.from("vault_experiences").select("id").eq("seller_id", sellerId);
  const ids = ((guides.data ?? []) as { id: string }[]).map((row) => row.id);
  if (guides.error || ids.length === 0) return none;

  const [purchases, refunds, reviews] = await Promise.all([
    admin
      .from("vault_purchases")
      .select("id,buyer_id,experience_id,payment_reference")
      .in("experience_id", ids)
      .eq("payment_status", "verified")
      .gt("amount_inr", 0),
    admin
      .from("vault_refund_requests")
      .select("purchase_id")
      .in("experience_id", ids)
      .in("status", ["approved", "refunded"]),
    admin
      .from("vault_reviews")
      .select("rating,purchase_id,user_id,experience_id")
      .in("experience_id", ids)
      .is("hidden_at", null),
  ]);
  type Purchase = { id: string; buyer_id: string; experience_id: string; payment_reference: string | null };
  const bought = (purchases.data ?? []) as Purchase[];
  // A refund made straight in Razorpay only marks the payment row.
  const references = bought.map((row) => row.payment_reference).filter((value): value is string => Boolean(value));
  const returned = references.length
    ? await admin
        .from("payments")
        .select("provider_payment_id")
        .in("provider_payment_id", references)
        .eq("status", "refunded")
    : { data: [], error: null };
  const failed = purchases.error ?? refunds.error ?? reviews.error ?? returned.error;
  if (failed) {
    logRouteError("vault/seller-stats", failed);
    return none;
  }

  const refunded = new Set((refunds.data as { purchase_id: string }[]).map((row) => row.purchase_id));
  const reversed = new Set((returned.data as { provider_payment_id: string }[]).map((row) => row.provider_payment_id));
  const sales = new Map(
    bought
      .filter((row) => !refunded.has(row.id) && !reversed.has(row.payment_reference ?? ""))
      .map((row) => [row.id, row]),
  );
  type Review = { rating: number; purchase_id: string | null; user_id: string; experience_id: string };
  const ratings = (reviews.data as Review[])
    .filter((row) => {
      const sale = sales.get(row.purchase_id ?? "");
      return sale && sale.buyer_id === row.user_id && sale.experience_id === row.experience_id;
    })
    .map((row) => Number(row.rating));
  return {
    verifiedSales: new Set([...sales.values()].map((row) => row.buyer_id)).size,
    ratings: ratings.length,
    rating: ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : null,
  };
}

export async function sellerIsProven(admin: SupabaseClient | null, sellerId: string): Promise<boolean> {
  return isProvenSeller(await loadSellerStats(admin, sellerId));
}
