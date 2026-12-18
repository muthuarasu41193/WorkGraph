/**
 * Everything is charged in Indian rupees (INR), plus GST.
 * Prices are listed before GST. Checkout adds GST on top, and Razorpay charges the total.
 * Amounts are whole paise, so the maths is integer-only.
 */
import { formatUsdCharge, USD_INR_RATE } from "./usd";

/** Price a new Interview Vault guide starts at, in rupees before GST. */
export const DEFAULT_GUIDE_PRICE_INR = 499;

/** GST on digital services in India. */
export const GST_RATE_PERCENT = 18;

export type ChargeBreakdown = {
  /** The listed price, before GST. */
  basePaise: number;
  gstPaise: number;
  /** What Razorpay charges: base plus GST. */
  totalPaise: number;
};

function safePaise(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

export function gstOnPaise(basePaise: number): number {
  return Math.round((safePaise(basePaise) * GST_RATE_PERCENT) / 100);
}

export function chargeBreakdown(basePaise: number): ChargeBreakdown {
  const base = safePaise(basePaise);
  const gstPaise = gstOnPaise(base);
  return { basePaise: base, gstPaise, totalPaise: base + gstPaise };
}

/** Charge for a price listed in whole rupees. */
export function chargeBreakdownFromRupees(rupees: number): ChargeBreakdown {
  return chargeBreakdown(safePaise(rupees) * 100);
}

export function formatInrPaise(paise: number): string {
  const safe = Math.max(0, Number.isFinite(paise) ? paise : 0);
  const whole = Math.round(safe) % 100 === 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(safe / 100);
}

export function formatInr(rupees: number): string {
  return formatInrPaise(rupees * 100);
}

/** A price as listed to buyers: "₹499 + GST". */
export function formatListedPrice(basePaise: number): string {
  return `${formatInrPaise(basePaise)} + GST`;
}

/** What the buyer pays at checkout, spelled out: "₹588.82 (₹499 + ₹89.82 GST)". */
export function formatChargeLine(basePaise: number): string {
  const { totalPaise, gstPaise, basePaise: base } = chargeBreakdown(basePaise);
  return `${formatInrPaise(totalPaise)} (${formatInrPaise(base)} + ${formatInrPaise(gstPaise)} GST)`;
}

/** Money from a payment row, in its own currency. Payments made while checkout was in dollars are USD. */
export function formatPaymentAmount(minorUnits: number, currency: string): string {
  return currency === "USD" ? formatUsdCharge(minorUnits) : formatInrPaise(minorUnits);
}

/** Rupee paise for a payment row, so totals can mix rupee payments with the few made in dollars. */
export function toRupeePaise(minorUnits: number, currency: unknown): number {
  return currency === "USD" ? Math.round(minorUnits * USD_INR_RATE) : minorUnits;
}
