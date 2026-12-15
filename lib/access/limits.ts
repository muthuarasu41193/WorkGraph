import { LIMITS } from "@/lib/subscription/index";
import type { PaidFeature } from "@/lib/subscription/features";

/** Free monthly cap. Unconfigured paid features are 0 so the gate fails closed. -1 means unlimited. */
export function freeMonthlyLimit(feature: PaidFeature): number {
  switch (feature) {
    case "cover_letter":
      return LIMITS.free.coverLettersPerMonth;
    case "tailoring":
      return LIMITS.free.tailoringPerMonth;
    case "resume_report":
      return LIMITS.free.resumeReportsPerMonth;
    case "resume_parse":
      return LIMITS.free.resumeParsesPerMonth;
    case "resume_analysis":
      return LIMITS.free.resumeAnalysesPerMonth;
    case "ats_score":
      return LIMITS.free.atsScoresPerMonth;
    case "talent_intelligence":
      return LIMITS.free.talentIntelligencePerMonth;
    default:
      return 0;
  }
}

export function utcMonthWindow(now: Date): { since: Date; resetsAt: Date } {
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return { since, resetsAt };
}
