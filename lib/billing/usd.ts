/**
 * Prices are shown in US dollars. Razorpay still charges rupees, so every
 * dollar price is converted at one rate, and checkout states the rupee amount.
 * Set NEXT_PUBLIC_USD_INR_RATE to change the rate; it is read at build time.
 */

export const DEFAULT_USD_INR_RATE = 95;

export function parseUsdInrRate(raw: string | undefined): number {
  const value = Number((raw ?? "").trim());
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_USD_INR_RATE;
}

export const USD_INR_RATE = parseUsdInrRate(process.env.NEXT_PUBLIC_USD_INR_RATE);

/** Rupee amount stored and charged for a dollar price. */
export function usdToRupees(usd: number): number {
  return Math.round(Math.max(0, usd) * USD_INR_RATE);
}

export function usdToPaise(usd: number): number {
  return usdToRupees(usd) * 100;
}

export function paiseToUsdCents(paise: number): number {
  return Math.round(Math.max(0, paise) / USD_INR_RATE);
}

export function formatUsdCents(cents: number): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

export function formatUsdFromPaise(paise: number): string {
  return formatUsdCents(paiseToUsdCents(paise));
}

export function formatUsdFromRupees(rupees: number): string {
  return formatUsdFromPaise(rupees * 100);
}

/** The exact amount Razorpay will take. Shown wherever money changes hands. */
export function formatRupeeCharge(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.max(0, paise) / 100);
}

const DEFAULT_GUIDE_PRICE_USD = 6;

/** What the sell form shows for a saved rupee price. */
export function sellerPriceField(savedRupees: number | undefined): string {
  if (savedRupees === undefined) return String(DEFAULT_GUIDE_PRICE_USD);
  const cents = paiseToUsdCents(savedRupees * 100);
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/**
 * Rupee price to save for the sell form's dollar value. An untouched field keeps
 * the saved price; an edited one is a whole number of dollars.
 */
export function sellerPriceRupees(input: string, savedRupees: number | undefined): number {
  if (savedRupees !== undefined && input === sellerPriceField(savedRupees)) return savedRupees;
  const dollars = Number(input);
  if (!Number.isFinite(dollars) || dollars <= 0) return usdToRupees(DEFAULT_GUIDE_PRICE_USD);
  return usdToRupees(Math.max(1, Math.round(dollars)));
}
