/** Shared shapes and constants for the match engine. The model only ever produces items and ratings; code produces the score. */

export const LEVELS = ["shown_with_result", "shown", "partly", "mentioned", "missing"] as const;
export type Level = (typeof LEVELS)[number];

export const GROUPS = ["skill", "requirement", "responsibility"] as const;
export type Group = (typeof GROUPS)[number];

export const IMPORTANCES = ["must", "important", "nice"] as const;
export type Importance = (typeof IMPORTANCES)[number];

export type ExtractedItem = {
  id: string;
  group: Group;
  importance: Importance;
  text: string;
  keywords: string[];
};

/** One citable line of the resume. `id` is a bullet id, `<itemId>:head` or `<itemId>:tags`. */
export type Evidence = { id: string; text: string };

export type VerifiedRating = { itemId: string; level: Level; evidence: string[] };

export type RatedItem = ExtractedItem & { level: Level; evidence: string[] };

export type GroupScore = { score: number; items: number };

export type MatchBreakdown = {
  /** Integer 0 to 100, computed by code. */
  score: number;
  label: "Low fit" | "Some fit" | "Good fit" | "Strong fit";
  covered: number;
  total: number;
  biggestGap: string | null;
  groups: Partial<Record<Group, GroupScore>>;
  items: RatedItem[];
};

/** Bump on any change to weights, labels or the rating prompt. Part of the report cache key. */
export const SCORER_VERSION = "1";
export const EXTRACT_PROMPT_VERSION = "match-extract-v1";

export const DISCLAIMER =
  "An estimate of how well your resume covers this posting, not a chance of being hired.";

export const MAX_ITEMS = 40;
export const MAX_ITEM_TEXT = 300;
export const MAX_KEYWORDS = 8;
export const MAX_CITATIONS = 3;
