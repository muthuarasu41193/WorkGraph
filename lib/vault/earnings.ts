/**
 * Contributor earnings helpers for Interview Vault.
 * Fee rate is a planning assumption, not final policy — label it in UI.
 */

import { formatInr } from "@/lib/billing/inr";
import { GUIDE_TYPES, GUIDE_TYPE_LABELS, PRICE_BANDS, type GuideType } from "./price-bands";

/** Planning assumption only. Not final fee policy. Override via VAULT_PLATFORM_FEE_RATE (0–1). */
export const VAULT_PLATFORM_FEE_RATE_DEFAULT = 0.25;

export const VAULT_PLATFORM_FEE_LABEL =
  "Platform fee rate is a planning assumption (not final policy).";

export function getVaultPlatformFeeRate(envValue?: string | null): number {
  const raw = (envValue ?? process.env.VAULT_PLATFORM_FEE_RATE ?? "").trim();
  if (!raw) return VAULT_PLATFORM_FEE_RATE_DEFAULT;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 1) return VAULT_PLATFORM_FEE_RATE_DEFAULT;
  return Math.round(n * 10_000) / 10_000;
}

export type VaultEarningsBreakdown = {
  /** Gross sale amount in INR (from verified purchase rows only). */
  grossInr: number;
  feeRate: number;
  feeInr: number;
  netInr: number;
  feeRatePercentLabel: string;
  feePolicyNote: string;
};

function roundMoney(amount: number): number {
  return Math.round(Math.max(0, amount) * 100) / 100;
}

/**
 * Compute fee breakdown from a server-side gross INR total.
 * Never accepts a client-supplied fee or net.
 */
export function computeContributorEarnings(
  grossInr: number,
  feeRate: number = getVaultPlatformFeeRate(),
): VaultEarningsBreakdown {
  const safeGross = Number.isFinite(grossInr) ? Math.max(0, grossInr) : 0;
  const safeRate =
    Number.isFinite(feeRate) && feeRate >= 0 && feeRate <= 1 ? feeRate : VAULT_PLATFORM_FEE_RATE_DEFAULT;
  const feeInr = roundMoney(safeGross * safeRate);
  const netInr = roundMoney(safeGross - feeInr);
  const percent = Math.round(safeRate * 10_000) / 100;

  return {
    grossInr: roundMoney(safeGross),
    feeRate: safeRate,
    feeInr,
    netInr,
    feeRatePercentLabel: `${percent}%`,
    feePolicyNote: VAULT_PLATFORM_FEE_LABEL,
  };
}

export type VaultEarningsRow = {
  kind: "lowest" | "suggested" | "highest";
  /** Listed price before GST. */
  priceInr: number;
  shareInr: number;
  keepInr: number;
};

/** What one sale splits into, at the lowest, suggested and highest price of each guide type. */
export function vaultEarningsTable(feeRate: number = getVaultPlatformFeeRate()): {
  feePercentLabel: string;
  types: Array<{ type: GuideType; label: string; rows: VaultEarningsRow[] }>;
} {
  const row = (kind: VaultEarningsRow["kind"], priceInr: number): VaultEarningsRow => {
    const { feeInr, netInr } = computeContributorEarnings(priceInr, feeRate);
    return { kind, priceInr, shareInr: feeInr, keepInr: netInr };
  };

  return {
    feePercentLabel: computeContributorEarnings(0, feeRate).feeRatePercentLabel,
    types: GUIDE_TYPES.map((type) => {
      const { min, suggested, max } = PRICE_BANDS[type];
      return {
        type,
        label: GUIDE_TYPE_LABELS[type],
        rows: [row("lowest", min), row("suggested", suggested), row("highest", max)],
      };
    }),
  };
}

/** Seller earnings in rupees, with paise only when there are some. Earnings exclude GST. */
export function formatInrEarnings(amountInr: number): string {
  return formatInr(Math.max(0, Number.isFinite(amountInr) ? amountInr : 0));
}

/** Empty seller dashboard payload (verified purchases only; zero earnings). */
export function emptyVaultEarningsDashboard() {
  const fee = computeContributorEarnings(0);
  return {
    total_earnings_inr: 0,
    platform_fee_rate: fee.feeRate,
    platform_fee_inr: fee.feeInr,
    net_earnings_inr: fee.netInr,
    fee_rate_percent_label: fee.feeRatePercentLabel,
    fee_policy_note: fee.feePolicyNote,
    total_views: 0,
    total_sales: 0,
    experiences: [] as [],
    sales_by_day: [] as Array<{ date: string; sales: number; earnings_inr: number }>,
  };
}
