/**
 * Cost assumptions behind every ESTIMATE on the business dashboard: payment fee percent, a fixed fee
 * per payment in rupees, and the USD to INR rate. Defaults apply while the settings table is missing.
 * Pure: reading and writing the table lives in store-supabase.ts. Called by build.ts, actions.ts and the page.
 */
import { z } from "zod";

import { DEFAULT_USD_INR_RATE } from "@/lib/billing/usd";

export type Assumptions = {
  /** Share of each payment kept by the payment provider, in percent (for example 2.36). */
  paymentFeePercent: number;
  /** Fixed fee per payment, in rupees. */
  paymentFixedFeeInr: number;
  /** Rupees per US dollar, used only to show dollar figures for rupee cash. */
  usdInrRate: number;
};

/** Razorpay's standard 2% plus 18% tax on the fee is about 2.36%. The owner should confirm their own rate. */
export const DEFAULT_ASSUMPTIONS: Assumptions = {
  paymentFeePercent: 2.36,
  paymentFixedFeeInr: 0,
  usdInrRate: DEFAULT_USD_INR_RATE,
};

export type AssumptionsState =
  | { source: "table"; values: Assumptions }
  | { source: "defaults"; values: Assumptions; reason: "missing" | "error" | "empty" };

export const assumptionsSchema = z
  .object({
    paymentFeePercent: z.number().finite().min(0).max(20),
    paymentFixedFeeInr: z.number().finite().min(0).max(1000),
    usdInrRate: z.number().finite().min(1).max(1000),
  })
  .strict();

export function defaultsState(reason: "missing" | "error" | "empty"): AssumptionsState {
  return { source: "defaults", values: { ...DEFAULT_ASSUMPTIONS }, reason };
}

/** Reads one database row (numeric columns may arrive as numbers or strings). Null when it is not usable. */
export function assumptionsFromRow(row: Record<string, unknown> | null | undefined): Assumptions | null {
  if (!row) return null;
  const parsed = assumptionsSchema.safeParse({
    paymentFeePercent: Number(row.payment_fee_percent),
    paymentFixedFeeInr: Number(row.payment_fixed_fee_inr),
    usdInrRate: Number(row.usd_inr_rate),
  });
  return parsed.success ? parsed.data : null;
}
