/**
 * CSV of dashboard AGGREGATES: one long table (section, label, period, value, unit, note). No per-user rows,
 * no ids, no emails. Cells are escaped and formula-looking text is neutralised by toCsv. Estimates are marked.
 */
import { csvCell } from "@/lib/admin/csv";

import type { AnalyticsView } from "./build";
import { inrToUsd, paiseToInr } from "./compute";

export const EXPORT_HEADER = ["section", "label", "period", "value", "unit", "note"] as const;
type Line = [section: string, label: string, period: string, value: string | number, unit: string, note: string];

const EST = "estimate";

function cashLines(view: AnalyticsView, lines: Line[]): void {
  if (view.cash.kind !== "ok") return;
  const rate = view.assumptions.values.usdInrRate;
  const add = (section: string, period: string, point: { grossPaise: number; refundPaise: number; netPaise: number; count: number }) => {
    lines.push([section, "cash collected", period, paiseToInr(point.grossPaise), "INR", ""]);
    lines.push([section, "refunds", period, paiseToInr(point.refundPaise), "INR", ""]);
    lines.push([section, "net cash", period, paiseToInr(point.netPaise), "INR", ""]);
    lines.push([section, "net cash in USD", period, inrToUsd(paiseToInr(point.netPaise), rate), "USD", `${EST}, at ${rate} INR per USD`]);
    lines.push([section, "payments", period, point.count, "count", ""]);
  };
  for (const point of view.cash.value.byMonth) add("cash by month", point.period, point);
  for (const point of view.cash.value.byDay) add("cash by day", point.period, point);
  const repeat = view.cash.value.repeat;
  lines.push(["repeat purchase", "Pass buyers", "last 365 days", repeat.buyers, "people", ""]);
  lines.push(["repeat purchase", "bought more than once", "last 365 days", repeat.repeaters, "people", ""]);
  lines.push(["repeat purchase", "repeat purchase rate", "last 365 days", repeat.rate ?? "", "percent", ""]);
}

export function analyticsLines(view: AnalyticsView): Line[] {
  const lines: Line[] = [];
  const a = view.assumptions.values;
  lines.push(["assumptions", "payment fee", "", a.paymentFeePercent, "percent", `${EST} input (${view.assumptions.source})`]);
  lines.push(["assumptions", "fixed fee per payment", "", a.paymentFixedFeeInr, "INR", `${EST} input`]);
  lines.push(["assumptions", "USD to INR rate", "", a.usdInrRate, "INR per USD", `${EST} input`]);
  cashLines(view, lines);
  if (view.signups.kind === "ok") for (const d of view.signups.value.byDay) lines.push(["signups by day", "signups", d.period, d.count, "count", ""]);
  if (view.passes.kind === "ok") {
    const p = view.passes.value;
    lines.push(["passes", "active paid Passes", "now", p.paid, "count", ""]);
    lines.push(["passes", "active complimentary access", "now", p.complimentary ?? "", "count", ""]);
    lines.push(["passes", "founders", "now", p.founders ?? "", "count", ""]);
    lines.push(["passes", "Passes ending in the next 7 days", "now", p.expiring7, "count", ""]);
  }
  if (view.funnel.kind === "ok") for (const s of view.funnel.value.steps) lines.push(["activation funnel", s.stage, "last 30 days", s.users, "users", "distinct users"]);
  if (view.active.kind === "ok") {
    const u = view.active.value.users;
    lines.push(["active users", "active users", "1 day", u.d1, "users", ""]);
    lines.push(["active users", "active users", "7 days", u.d7, "users", ""]);
    lines.push(["active users", "active users", "30 days", u.d30, "users", ""]);
  }
  if (view.adoption.kind === "ok") {
    for (const f of view.adoption.value.rows) {
      lines.push(["feature adoption", f.feature, "last 30 days", f.users, "users", `${f.uses} uses, ${f.usesPerUser} per user`]);
    }
  }
  if (view.ai.kind === "ok") {
    const ai = view.ai.value;
    for (const f of ai.summary.byFeature) lines.push(["AI cost by feature", f.feature, "last 90 days", Math.round(f.costUsd * 10000) / 10000, "USD", `${EST}; ${f.calls} calls, ${f.failed} failed`]);
    for (const g of ai.byGroup) lines.push(["AI cost by plan state", g.group, "last 90 days", Math.round(g.costUsd * 10000) / 10000, "USD", `${EST}; ${g.users} users`]);
    lines.push(["AI", "failed requests", "last 90 days", ai.summary.failed, "count", ""]);
    lines.push(["AI", "users whose AI cost exceeds what they paid", "last 90 days", ai.overspend.count, "users", EST]);
    lines.push(["AI", "total excess over what they paid", "last 90 days", Math.round(ai.overspend.totalExcessUsd * 100) / 100, "USD", EST]);
  }
  if (view.margin.kind === "ok") {
    for (const m of view.margin.value.rows) {
      lines.push(["margin per Pass", `${m.planId} average price`, "last 90 days", m.avgPriceUsd, "USD", EST]);
      lines.push(["margin per Pass", `${m.planId} payment fee`, "last 90 days", m.feeUsd, "USD", EST]);
      lines.push(["margin per Pass", `${m.planId} average AI cost per buyer`, "last 90 days", m.avgAiCostUsd, "USD", EST]);
      lines.push(["margin per Pass", `${m.planId} gross margin`, "last 90 days", m.marginUsd, "USD", EST]);
    }
  }
  return lines;
}

/** Real numbers (including negatives) are written as they are; every text cell gets the formula guard. */
const cell = (value: string | number): string => (typeof value === "number" && Number.isFinite(value) ? String(value) : csvCell(value));

export function analyticsCsv(view: AnalyticsView): string {
  const rows = analyticsLines(view).map((line) => line.map(cell).join(","));
  return [EXPORT_HEADER.join(","), ...rows].join("\r\n") + "\r\n";
}
