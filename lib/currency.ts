import { USD_INR_RATE } from "./billing/usd";

export type SupportedCurrency = "INR" | "USD" | "EUR" | "GBP" | "CAD" | "AUD" | "SGD" | "AED";

const INR_FX: Record<SupportedCurrency, number> = {
  INR: 1,
  USD: 1 / USD_INR_RATE,
  EUR: 0.011,
  GBP: 0.0094,
  CAD: 0.016,
  AUD: 0.018,
  SGD: 0.016,
  AED: 0.044,
};

const CURRENCY_LOCALE: Record<SupportedCurrency, string> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "en-DE",
  GBP: "en-GB",
  CAD: "en-CA",
  AUD: "en-AU",
  SGD: "en-SG",
  AED: "en-AE",
};

export function convertInrToCurrency(amountInr: number, currency: SupportedCurrency): number {
  return Math.max(0, amountInr) * INR_FX[currency];
}

export function formatCurrencyAmount(amount: number, currency: SupportedCurrency, locale?: string): string {
  return new Intl.NumberFormat(locale ?? CURRENCY_LOCALE[currency], {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Math.max(0, amount));
}

