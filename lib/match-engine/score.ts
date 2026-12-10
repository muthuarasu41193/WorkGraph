/**
 * The only place a score is made. Pure and deterministic: the model's ratings go in
 * (already verified), a number and a label come out.
 */
import type {
  ExtractedItem,
  Group,
  GroupScore,
  Importance,
  Level,
  MatchBreakdown,
  RatedItem,
  VerifiedRating,
} from "./types";

export const LEVEL_VALUE: Record<Level, number> = {
  shown_with_result: 1,
  shown: 0.75,
  partly: 0.5,
  mentioned: 0.25,
  missing: 0,
};

export const IMPORTANCE_WEIGHT: Record<Importance, number> = { must: 2, important: 1.5, nice: 1 };

export const GROUP_WEIGHT: Record<Group, number> = { skill: 50, requirement: 30, responsibility: 20 };

const COVERED_AT = LEVEL_VALUE.partly;
const GROUP_ORDER: readonly Group[] = ["skill", "requirement", "responsibility"];

export function labelFor(score: number): MatchBreakdown["label"] {
  if (score >= 80) return "Strong fit";
  if (score >= 60) return "Good fit";
  if (score >= 40) return "Some fit";
  return "Low fit";
}

function rateAll(items: ExtractedItem[], ratings: VerifiedRating[]): RatedItem[] {
  const byItem = new Map<string, VerifiedRating>();
  for (const rating of ratings) if (!byItem.has(rating.itemId)) byItem.set(rating.itemId, rating);
  return items.map((entry) => {
    const rating = byItem.get(entry.id);
    return { ...entry, level: rating?.level ?? "missing", evidence: rating?.evidence ?? [] };
  });
}

function groupScore(rated: RatedItem[]): number {
  let weighted = 0;
  let weights = 0;
  for (const entry of rated) {
    const weight = IMPORTANCE_WEIGHT[entry.importance];
    weighted += weight * LEVEL_VALUE[entry.level];
    weights += weight;
  }
  return weights === 0 ? 0 : weighted / weights;
}

/** The uncovered item that costs the most: importance times how far it is from fully shown. First in order wins a tie. */
function biggestGap(rated: RatedItem[]): string | null {
  let best: { text: string; cost: number } | null = null;
  for (const entry of rated) {
    const value = LEVEL_VALUE[entry.level];
    if (value >= COVERED_AT) continue;
    const cost = IMPORTANCE_WEIGHT[entry.importance] * (1 - value);
    if (!best || cost > best.cost) best = { text: entry.text, cost };
  }
  return best?.text ?? null;
}

/** Null when there is nothing to score. Every group with no items is dropped and the rest re-scaled. */
export function scoreMatch(items: ExtractedItem[], ratings: VerifiedRating[]): MatchBreakdown | null {
  if (items.length === 0) return null;
  const rated = rateAll(items, ratings);

  const groups: Partial<Record<Group, GroupScore>> = {};
  let weighted = 0;
  let weights = 0;
  for (const group of GROUP_ORDER) {
    const inGroup = rated.filter((entry) => entry.group === group);
    if (inGroup.length === 0) continue;
    const value = groupScore(inGroup);
    groups[group] = { score: Math.round(value * 100), items: inGroup.length };
    weighted += GROUP_WEIGHT[group] * value;
    weights += GROUP_WEIGHT[group];
  }

  const score = Math.round((weighted / weights) * 100);
  return {
    score,
    label: labelFor(score),
    covered: rated.filter((entry) => LEVEL_VALUE[entry.level] >= COVERED_AT).length,
    total: rated.length,
    biggestGap: biggestGap(rated),
    groups,
    items: rated,
  };
}
