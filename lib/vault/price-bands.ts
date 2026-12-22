/**
 * What a paid guide may cost, in whole rupees before GST. Sellers pick inside the
 * band. The database holds the same numbers (vault_guard_price_band), so change
 * both together.
 */
export const GUIDE_TYPES = ["single_round", "full_guide"] as const;
export type GuideType = (typeof GUIDE_TYPES)[number];

export const GUIDE_TYPE_LABELS: Record<GuideType, string> = {
  single_round: "Single round note",
  full_guide: "Full company and role guide",
};

export const PRICE_BANDS: Record<GuideType, { min: number; max: number; suggested: number }> = {
  single_round: { min: 99, max: 199, suggested: 149 },
  full_guide: { min: 199, max: 999, suggested: 499 },
};

/** A proven seller may charge more for a full guide. */
export const PROVEN_SELLER = { minSales: 10, minRatings: 5, minRating: 4.5, fullGuideMax: 1999 } as const;

/** `verifiedSales` counts different paying buyers, so one friend cannot make a record. */
export type SellerStats = { verifiedSales: number; ratings: number; rating: number | null };

export function isGuideType(value: unknown): value is GuideType {
  return (GUIDE_TYPES as readonly unknown[]).includes(value);
}

export function isProvenSeller({ verifiedSales, ratings, rating }: SellerStats): boolean {
  return (
    verifiedSales >= PROVEN_SELLER.minSales &&
    ratings >= PROVEN_SELLER.minRatings &&
    rating != null &&
    rating >= PROVEN_SELLER.minRating
  );
}

export function priceBandFor(type: GuideType, proven: boolean) {
  const band = PRICE_BANDS[type];
  return proven && type === "full_guide" ? { ...band, max: PROVEN_SELLER.fullGuideMax } : band;
}

/** Null if the price is allowed, otherwise the reason to show the seller. */
export function checkGuidePrice(price: unknown, type: GuideType, proven: boolean): string | null {
  const { min, max } = priceBandFor(type, proven);
  if (typeof price === "number" && Number.isInteger(price) && price >= min && price <= max) return null;
  return `A ${GUIDE_TYPE_LABELS[type].toLowerCase()} must be priced between ₹${min} and ₹${max.toLocaleString("en-IN")}, in whole rupees before GST.`;
}
