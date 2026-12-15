"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { WG_COLORS } from "@/lib/design-tokens";

export type ChartDatum = { label: string; value: number };

/**
 * One-series bar chart in the repo's single accent colour. The wrapper is an image with a text summary;
 * the real data is always in the table the page renders beneath it, so the chart itself is not focusable.
 */
export function AnalyticsChart({
  data,
  summary,
  valueLabel,
  layout = "horizontal",
  height = 240,
}: {
  data: ChartDatum[];
  summary: string;
  valueLabel: string;
  layout?: "horizontal" | "vertical";
  height?: number;
}) {
  const vertical = layout === "vertical";
  return (
    <div role="img" aria-label={summary} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={vertical ? "vertical" : "horizontal"} margin={{ left: 8, right: 16, top: 8, bottom: 8 }} accessibilityLayer={false}>
          <CartesianGrid strokeDasharray="3 3" vertical={vertical} horizontal={!vertical} stroke={WG_COLORS.border} />
          {vertical ? (
            <>
              <XAxis type="number" tick={{ fontSize: 11, fill: WG_COLORS.inkSubtle }} allowDecimals />
              <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 11, fill: WG_COLORS.inkSubtle }} axisLine={false} tickLine={false} />
            </>
          ) : (
            <>
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: WG_COLORS.inkSubtle }} interval="preserveStartEnd" minTickGap={24} />
              <YAxis tick={{ fontSize: 11, fill: WG_COLORS.inkSubtle }} allowDecimals width={48} />
            </>
          )}
          <Tooltip
            contentStyle={{ borderRadius: 8, border: `1px solid ${WG_COLORS.hairline}`, fontSize: 12, background: WG_COLORS.surfaceRaised, color: WG_COLORS.ink }}
          />
          <Bar dataKey="value" name={valueLabel} fill={WG_COLORS.primary} radius={vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
