/** Stubs, to be written after the tests have failed. */
export type ListingRow = { status: string; published_at: string | null; price_inr?: number };
export type ListingState = "draft" | "live" | "hidden" | "deleted";

export function listingState(_row: ListingRow): ListingState {
  return "draft";
}

export function buyerKeepsAccess(_row: ListingRow, _payment: string | null): boolean {
  return false;
}

export function settlesPayments(_row: ListingRow): boolean {
  return false;
}

export function editRefusal(_stored: ListingRow, _input: object): string | null {
  return null;
}

export function rulesStatus(stored: ListingRow, _next: string | undefined): string {
  return stored.status;
}
