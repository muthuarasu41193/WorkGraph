import { LIMITS } from "@/lib/subscription/index";
import type { PaidFeature } from "@/lib/subscription/features";

const LIMIT_KEY: Record<PaidFeature, keyof typeof LIMITS.free> = {
  cover_letter: "coverLettersPerMonth",
  tailoring: "tailoringPerMonth",
  resume_report: "resumeReportsPerMonth",
  resume_parse: "resumeParsesPerMonth",
  resume_analysis: "resumeAnalysesPerMonth",
  ats_score: "atsScoresPerMonth",
  talent_intelligence: "talentIntelligencePerMonth",
  question_unlock: "questionUnlocksPerMonth",
  countdown: "countdownsPerMonth",
  practice_feedback: "practiceAnswersPerMonth",
};

/** Built-in free monthly cap. Unconfigured paid features are 0 so the gate fails closed. -1 means unlimited. */
export function freeMonthlyLimit(feature: PaidFeature): number {
  const key = LIMIT_KEY[feature];
  return key ? LIMITS.free[key] : 0;
}

/** Built-in monthly cap on a paid plan. These are the defaults used before the plan tables exist. */
export function builtInPaidLimit(feature: PaidFeature, tier: "premium" | "pro"): number {
  const key = LIMIT_KEY[feature];
  return key ? LIMITS[tier][key] : 0;
}

export function utcMonthWindow(now: Date): { since: Date; resetsAt: Date } {
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return { since, resetsAt };
}
