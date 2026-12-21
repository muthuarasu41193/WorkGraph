/** Pure view models for /account/subscription. No database, no clock (callers pass `now`). */
import type { AccessGrant } from "@/lib/access/types";

import { formatPassUntil } from "./display";
import { formatPaymentAmount } from "./inr";
import { parseSprintSlug } from "./sprint";

export type PlanStatus =
  | { kind: "founder" }
  | { kind: "paid"; tier: "premium" | "pro"; until: string | null; alsoComplimentary: boolean }
  | { kind: "complimentary"; until: string | null }
  | { kind: "expired"; since: string }
  | { kind: "free" };

export function describePlanStatus(input: {
  founder: boolean;
  subscription: { tier: string; isActive: boolean; expiresAt?: Date };
  grants: readonly AccessGrant[];
  now: Date;
}): PlanStatus {
  if (input.founder) return { kind: "founder" };
  const { subscription, now } = input;
  const grant = input.grants.find(
    (g) =>
      g.kind === "allow" &&
      g.scopeType === "plan" &&
      (g.scopeKey === "premium" || g.scopeKey === "pro") &&
      !g.revokedAt &&
      (!g.expiresAt || g.expiresAt.getTime() > now.getTime()),
  );
  const paidTier = subscription.tier === "premium" || subscription.tier === "pro";
  if (paidTier && subscription.isActive) {
    return {
      kind: "paid",
      tier: subscription.tier as "premium" | "pro",
      until: subscription.expiresAt ? subscription.expiresAt.toISOString() : null,
      alsoComplimentary: Boolean(grant),
    };
  }
  if (grant) return { kind: "complimentary", until: grant.expiresAt ? grant.expiresAt.toISOString() : null };
  if (paidTier && subscription.expiresAt) return { kind: "expired", since: subscription.expiresAt.toISOString() };
  return { kind: "free" };
}

export function statusHeadline(status: PlanStatus): string {
  switch (status.kind) {
    case "founder":
      return "Founder access. Every feature is unlimited on this account. It is not a paid Pass.";
    case "paid": {
      const label = status.tier === "pro" ? "Pro access (set by WorkGraph, not bought)" : "WorkGraph Pass";
      return status.until ? `${label} active until ${formatPassUntil(status.until)}.` : `${label} is active.`;
    }
    case "complimentary":
      return status.until
        ? `Complimentary access from WorkGraph until ${formatPassUntil(status.until)}. You did not pay for it.`
        : "Complimentary access from WorkGraph. You did not pay for it.";
    case "expired":
      return `No active WorkGraph Pass. The last one ended ${formatPassUntil(status.since)}.`;
    default:
      return "No active WorkGraph Pass. You are on the free plan.";
  }
}

export type PaymentRowInput = {
  id: string;
  planId: string;
  amountPaise: number;
  /** Currency of the payment. A few rows from December 2026 are USD. */
  currency?: string;
  status: string;
  createdAt: string;
  refundAmountPaise: number | null;
};

export type PaymentRowView = {
  id: string;
  what: string;
  amount: string;
  statusLabel: string;
  date: string;
  refundNote: string | null;
};

export function describePaymentWhat(planId: string, planName: string | null): string {
  if (planId.startsWith("vault:")) return "Interview Vault guide";
  const sprint = parseSprintSlug(planId);
  if (sprint) return `Company Sprint (${sprint})`;
  return planName ?? "WorkGraph Pass";
}

const STATUS_LABEL: Record<string, string> = {
  paid: "Paid",
  failed: "Failed",
  created: "Not completed",
  refunded: "Refunded",
};

export function toPaymentRow(row: PaymentRowInput, planName: string | null): PaymentRowView {
  const refunded = row.refundAmountPaise ?? 0;
  const partial = row.status === "paid" && refunded > 0;
  return {
    id: row.id,
    what: describePaymentWhat(row.planId, planName),
    amount: formatPaymentAmount(row.amountPaise, row.currency ?? "INR"),
    statusLabel: partial ? "Partly refunded" : (STATUS_LABEL[row.status] ?? "Unknown"),
    date: formatPassUntil(row.createdAt).replace(/ IST$/, ""),
    refundNote: refunded > 0 ? `${formatPaymentAmount(refunded, row.currency ?? "INR")} refunded` : null,
  };
}

export const FEATURE_LABELS: Record<string, string> = {
  cover_letter: "Cover letters",
  tailoring: "Resume tailoring",
  talent_intelligence: "Talent Intelligence",
  ats_score: "ATS scores",
  resume_report: "Resume reports",
  resume_parse: "Resume parsing",
  resume_analysis: "Resume analysis",
  question_unlock: "Interview questions",
  countdown: "Interview countdowns",
  practice_feedback: "Answer feedback",
};

export function describeUsage(feature: string, used: number, limit: number): { label: string; usage: string } {
  const label = FEATURE_LABELS[feature] ?? feature;
  if (limit < 0) return { label, usage: `${used} used this month, no limit` };
  if (limit === 0) return { label, usage: "Not included in this plan" };
  return { label, usage: `${used} of ${limit} used this month` };
}
