/** Code-side checks on what the model returned. A claim the resume cannot back up becomes "missing". */
import type { ExtractResponse, RateResponse } from "./schemas";
import { MAX_CITATIONS, MAX_ITEMS, type Evidence, type ExtractedItem, type VerifiedRating } from "./types";

export function verifyItems(raw: ExtractResponse["items"]): ExtractedItem[] {
  const seen = new Set<string>();
  const items: ExtractedItem[] = [];
  for (const entry of raw) {
    const text = entry.text.trim();
    if (!text || seen.has(entry.id)) continue;
    seen.add(entry.id);
    items.push({ ...entry, text, keywords: [...new Set(entry.keywords)] });
    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

export type VerifiedRatings = {
  ratings: VerifiedRating[];
  /** Claims above "missing" that had no valid citation. */
  downgraded: number;
  /** Ratings for an unknown item, or a repeat of an item already rated. */
  dropped: number;
};

export function verifyRatings(raw: RateResponse, items: ExtractedItem[], evidence: Evidence[]): VerifiedRatings {
  const itemIds = new Set(items.map((entry) => entry.id));
  const evidenceIds = new Set(evidence.map((line) => line.id));
  const rated = new Set<string>();
  const ratings: VerifiedRating[] = [];
  let downgraded = 0;
  let dropped = 0;

  for (const entry of raw.ratings) {
    if (!itemIds.has(entry.itemId) || rated.has(entry.itemId)) {
      dropped += 1;
      continue;
    }
    rated.add(entry.itemId);

    const cited = [...new Set(entry.evidence.filter((id) => evidenceIds.has(id)))].slice(0, MAX_CITATIONS);
    if (entry.level !== "missing" && cited.length === 0) {
      downgraded += 1;
      ratings.push({ itemId: entry.itemId, level: "missing", evidence: [] });
      continue;
    }
    ratings.push({ itemId: entry.itemId, level: entry.level, evidence: entry.level === "missing" ? [] : cited });
  }

  return { ratings, downgraded, dropped };
}
