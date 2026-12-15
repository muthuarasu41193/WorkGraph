/** Monthly AI budget. Logs a warning when spend passes the alert level; exposes the numbers for the admin dashboard. */
import { utcMonthWindow } from "@/lib/access/limits";

import { supabaseAiStore, type AiStore } from "./store";

export type AiSpendSummary = {
  monthSpendUsd: number;
  budgetUsd: number;
  alertThresholdPct: number;
  percentOfBudget: number;
  overThreshold: boolean;
};

const CHECK_EVERY_MS = 10 * 60 * 1000;
let lastCheckedAt = 0;

export function summarizeSpend(
  monthSpendUsd: number,
  settings: { monthlyBudgetUsd: number; alertThresholdPct: number },
): AiSpendSummary {
  const budget = settings.monthlyBudgetUsd;
  const percentOfBudget = budget > 0 ? (monthSpendUsd / budget) * 100 : monthSpendUsd > 0 ? 100 : 0;
  return {
    monthSpendUsd,
    budgetUsd: budget,
    alertThresholdPct: settings.alertThresholdPct,
    percentOfBudget: Math.round(percentOfBudget * 10) / 10,
    overThreshold: percentOfBudget >= settings.alertThresholdPct,
  };
}

/** The numbers for the admin dashboard. null when the AI tables are not migrated yet. */
export async function getAiSpendSummary(
  deps: { store?: AiStore; now?: Date } = {},
): Promise<AiSpendSummary | null> {
  const store = deps.store ?? supabaseAiStore;
  const [settings, spend] = await Promise.all([
    store.readSettings(),
    store.readMonthSpend(utcMonthWindow(deps.now ?? new Date()).since),
  ]);
  if (!settings || spend === null) return null;
  return summarizeSpend(spend, settings);
}

/** At most once every ten minutes per server instance. Never throws. */
export async function checkAiBudget(
  deps: { store?: AiStore; now?: Date; force?: boolean; warn?: (line: string) => void } = {},
): Promise<AiSpendSummary | null> {
  const nowMs = (deps.now ?? new Date()).getTime();
  if (!deps.force && nowMs - lastCheckedAt < CHECK_EVERY_MS) return null;
  lastCheckedAt = nowMs;
  try {
    const summary = await getAiSpendSummary(deps);
    if (summary?.overThreshold) {
      const warn = deps.warn ?? ((line: string) => console.warn(line));
      warn(
        `[ai/budget] AI spend this month is $${summary.monthSpendUsd.toFixed(2)} of a $${summary.budgetUsd.toFixed(2)} budget (${summary.percentOfBudget}%, alert at ${summary.alertThresholdPct}%).`,
      );
    }
    return summary;
  } catch {
    return null;
  }
}
