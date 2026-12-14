/**
 * Words for the match ring. The percent is skill and title overlap from scoreJobRow, not a prediction
 * of being hired, so the labels speak of overlap. Safe to import from the browser.
 */
export type MatchTone = "strong" | "some" | "little";

export function matchBand(percent: number): { tone: MatchTone; label: string } {
  if (percent >= 70) return { tone: "strong", label: "Strong overlap" };
  if (percent >= 40) return { tone: "some", label: "Some overlap" };
  return { tone: "little", label: "Little overlap" };
}
