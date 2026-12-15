import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkAiBudget, getAiSpendSummary, summarizeSpend } from "../budget.ts";
import type { AiStore } from "../store.ts";

const SETTINGS = { monthlyBudgetUsd: 20, perUserDailyCeiling: 150, alertThresholdPct: 80 };
const storeWith = (spend: number | null, settings: typeof SETTINGS | null = SETTINGS): AiStore => ({
  insertUsage: async () => undefined,
  readPricing: async () => null,
  readSettings: async () => settings,
  readMonthSpend: async () => spend,
});

describe("AI budget", () => {
  it("summarizes spend against the budget", () => {
    assert.deepEqual(summarizeSpend(16, SETTINGS), {
      monthSpendUsd: 16, budgetUsd: 20, alertThresholdPct: 80, percentOfBudget: 80, overThreshold: true,
    });
    assert.equal(summarizeSpend(15.9, SETTINGS).overThreshold, false);
  });

  it("warns once spend passes the alert level", async () => {
    const lines: string[] = [];
    const summary = await checkAiBudget({ store: storeWith(17), force: true, warn: (l) => lines.push(l) });
    assert.equal(summary?.overThreshold, true);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /\$17\.00 of a \$20\.00 budget/);
  });

  it("stays quiet under the alert level and when checked again soon", async () => {
    const lines: string[] = [];
    await checkAiBudget({ store: storeWith(1), force: true, warn: (l) => lines.push(l) });
    const again = await checkAiBudget({ store: storeWith(99), warn: (l) => lines.push(l) });
    assert.equal(again, null);
    assert.deepEqual(lines, []);
  });

  it("returns null in legacy mode (tables missing) and never throws", async () => {
    assert.equal(await getAiSpendSummary({ store: storeWith(null) }), null);
    assert.equal(await getAiSpendSummary({ store: storeWith(5, null) }), null);
    const broken = { ...storeWith(1), readMonthSpend: async () => Promise.reject(new Error("x")) };
    assert.equal(await checkAiBudget({ store: broken, force: true }), null);
  });
});
