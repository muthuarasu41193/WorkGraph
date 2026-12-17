/**
 * Dollar helpers. WorkGraph charges in rupees, so these only cover two things:
 * the USD cost of AI providers (converted to rupees for the cost report), and the few
 * payments made while checkout briefly ran in dollars (December 2026).
 * Set NEXT_PUBLIC_USD_INR_RATE to change the rate; it is read at build time.
 */

export const DEFAULT_USD_INR_RATE = 95;

export function parseUsdInrRate(raw: string | undefined): number {
  const value = Number((raw ?? "").trim());
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_USD_INR_RATE;
}

export const USD_INR_RATE = parseUsdInrRate(process.env.NEXT_PUBLIC_USD_INR_RATE);

export function formatUsdCents(cents: number): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(Math.max(0, cents) / 100);
}

/** Dollars from a USD payment row, which stores US cents. */
export function formatUsdCharge(cents: number): string {
  return formatUsdCents(cents);
}

/** US cents an old dollar checkout would have charged for a rupee price. Only for verifying old orders. */
export function legacyUsdCentsForRupees(priceInr: number): number {
  if (!Number.isFinite(priceInr) || priceInr <= 0) return 0;
  return Math.round(Math.round(priceInr * 100) / USD_INR_RATE);
}
