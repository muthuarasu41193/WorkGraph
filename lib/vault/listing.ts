/**
 * Where a guide stands with buyers. A guide that was ever on sale keeps its
 * `published_at`, which tells a hidden guide from a deleted draft: both are
 * "archived" in the database.
 */
export type ListingRow = { status: string; published_at: string | null; price_inr?: number };
export type ListingState = "draft" | "live" | "hidden" | "deleted";

export function listingState({ status, published_at }: ListingRow): ListingState {
  if (status === "published") return "live";
  if (published_at) return "hidden";
  return status === "archived" ? "deleted" : "draft";
}

/** Whether someone who is not the seller may still read a guide that is not on sale. */
export function buyerKeepsAccess(row: ListingRow, paymentStatus: string | null): boolean {
  return listingState(row) === "hidden" && paymentStatus === "verified";
}

/** A guide an admin removed stays open only to its seller and to people who paid for it. */
export function closedByRemoval(
  row: { seller_id: string; removed_at: string | null },
  viewerId: string | null,
  paymentStatus: string | null,
): boolean {
  return Boolean(row.removed_at) && row.seller_id !== viewerId && paymentStatus !== "verified";
}

/** A payment started while the guide was on sale is settled after it is hidden. */
export function settlesPayments(row: ListingRow): boolean {
  const state = listingState(row);
  return state === "live" || state === "hidden";
}

/** Why a seller's change is refused because of where the guide stands. */
export function editRefusal(
  stored: ListingRow,
  input: { status?: string; price_inr?: number; [field: string]: unknown },
): string | null {
  const state = listingState(stored);
  if (state === "deleted") return "This draft was deleted.";
  if (state === "draft") return null;
  if (input.status === "draft") return "A published guide cannot become a draft. Hide it from sale instead.";
  // A buyer mid-checkout would be charged the old price and then refused.
  if (input.price_inr !== undefined && input.price_inr !== Number(stored.price_inr)) {
    return "The price of a published guide cannot change.";
  }
  return null;
}

/**
 * The status the publish rules judge a change by. Buyers still read a hidden
 * guide, so an edit to one is held to the same rules as an edit to a live one.
 */
export function rulesStatus(stored: ListingRow, nextStatus: string | undefined): string {
  return nextStatus === undefined && listingState(stored) === "hidden" ? "published" : stored.status;
}
