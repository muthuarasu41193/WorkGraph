/**
 * Seller payouts: the switch, the rules, the details a seller gives and the
 * state of each sale. Pure. No money is moved by code.
 */
import { chargeBreakdownFromRupees, formatInr, GST_RATE_PERCENT, toRupeePaise } from "../billing/inr";
import { legacyUsdCentsForRupees } from "../billing/usd";

import { computeContributorEarnings, getVaultPlatformFeeRate } from "./earnings";
import { getVaultRefundWindowDays } from "./refunds";

/** Payouts below this wait for more sales. */
export const VAULT_PAYOUT_MIN_INR = 500;
const MIN_HOLD_DAYS = 14;
/** Change this whenever `payoutRules` changes. It is stored with the seller's acceptance. */
export const PAYOUT_RULES_VERSION = "1";

const DAY_MS = 86_400_000;
/** Orders opened before this carried the bare price, with no GST on top. */
const GST_SINCE = Date.parse("2026-12-18T00:00:00Z");

export function payoutsEnabled(envValue: string | undefined = process.env.VAULT_PAYOUTS_ENABLED): boolean {
  return envValue?.trim().toLowerCase() === "true";
}

/** A sale is held until a refund can no longer be asked for, and at least 14 days. */
export function payoutHoldDays(refundWindowDays: number = getVaultRefundWindowDays()): number {
  return Math.max(MIN_HOLD_DAYS, refundWindowDays);
}

export function payoutRules(): string[] {
  const fee = computeContributorEarnings(0, getVaultPlatformFeeRate()).feeRatePercentLabel;
  return [
    `WorkGraph keeps ${fee} of the price before GST.`,
    `A sale is held for ${payoutHoldDays()} days, and longer while a refund request is open.`,
    `A payout is made once your ready total reaches ${formatInr(VAULT_PAYOUT_MIN_INR)}.`,
    "WorkGraph pays by hand to your UPI ID or bank account. No payout date is promised.",
    "Refunds, and tax the law requires, are taken out. Your own income tax and GST are yours to pay.",
  ];
}

export type PayoutMethod = "upi" | "bank";

export type PayoutDetails = {
  legalName: string;
  pan: string;
  method: PayoutMethod;
  upiId: string | null;
  accountNumber: string | null;
  ifsc: string | null;
};

export type MaskedPayoutDetails = {
  legalName: string;
  panMasked: string;
  method: PayoutMethod;
  upiId: string | null;
  accountMasked: string | null;
  ifsc: string | null;
};

export type PayoutField = keyof PayoutDetails | "acceptRules";
export type PayoutErrors = Partial<Record<PayoutField, string>>;

const LEGAL_NAME = /^[\p{L}\p{M} .'’-]{2,100}$/u;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const UPI_ID = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,63}$/i;
const ACCOUNT_NUMBER = /^[0-9]{9,18}$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/** Errors never repeat what was typed, so they are safe to send back or show. */
export function parsePayoutDetails(
  input: unknown,
): { ok: true; value: PayoutDetails } | { ok: false; errors: PayoutErrors } {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const errors: PayoutErrors = {};
  const check = (field: PayoutField, ok: boolean, message: string) => {
    if (!ok) errors[field] = message;
  };

  const legalName = text("legalName").replace(/\s+/g, " ");
  const pan = text("pan").toUpperCase();
  const method = text("method");
  const upiId = text("upiId");
  const accountNumber = text("accountNumber").replace(/\s/g, "");
  const ifsc = text("ifsc").toUpperCase();

  check("legalName", LEGAL_NAME.test(legalName), "Write your name as it is on your PAN card.");
  check("pan", PAN.test(pan), "A PAN is five letters, four digits and a letter.");
  check("method", method === "upi" || method === "bank", "Choose UPI or bank account.");
  if (method === "upi") check("upiId", UPI_ID.test(upiId), "A UPI ID looks like name@bank.");
  if (method === "bank") {
    check("accountNumber", ACCOUNT_NUMBER.test(accountNumber), "An account number is 9 to 18 digits.");
    check("ifsc", IFSC.test(ifsc), "An IFSC is four letters, a zero and six more characters.");
  }
  check("acceptRules", body.acceptRules === true, "Tick to accept the payout rules.");

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const bank = method === "bank";
  return {
    ok: true,
    value: {
      legalName,
      pan,
      method: method as PayoutMethod,
      upiId: bank ? null : upiId,
      accountNumber: bank ? accountNumber : null,
      ifsc: bank ? ifsc : null,
    },
  };
}

export function maskPan(pan: string): string {
  return `••••••${pan.slice(-4)}`;
}

export function maskAccountNumber(accountNumber: string): string {
  return `••••${accountNumber.slice(-4)}`;
}

export type SalePayment = {
  status: string;
  amountPaise: number;
  currency: string;
  refundedPaise: number;
  paidAt: string | null;
  orderedAt: string | null;
};

export type SaleInput = {
  purchaseId: string;
  experienceId: string;
  guide: string;
  purchasedAt: string;
  amountInr: number;
  /** The payment row that paid for this purchase. Null when none matches. */
  payment: SalePayment | null;
  refundRequest: string | null;
  payout: {
    paidOn: string;
    priceInr: number;
    feeInr: number;
    keepInr: number;
    /** A later payout already took this sale's money back. */
    recovered: boolean;
  } | null;
};

export type SaleState = "on_hold" | "ready" | "paid" | "refunded";

export type Sale = {
  purchaseId: string;
  experienceId: string;
  guide: string;
  soldAt: string;
  priceInr: number;
  feeInr: number;
  keepInr: number;
  state: SaleState;
  /** When an on-hold sale clears, if only time is holding it. */
  readyOn: string | null;
  paidOn: string | null;
  refundedAfterPayment: boolean;
  /** Paid, then refunded, and not yet taken out of a later payout. */
  owedBackInr: number;
};

const toPaise = (inr: number) => Math.round(inr * 100);
const fromPaise = (paise: number) => paise / 100;

/**
 * The price before GST that was really paid. The stored purchase amount can be
 * stale or was written by the buyer, so the payment decides.
 */
export function salePriceInr(amountInr: number, payment: SalePayment | null): number {
  if (!payment) return amountInr;
  const { amountPaise } = payment;
  if (payment.currency !== "INR") {
    if (amountPaise === legacyUsdCentsForRupees(amountInr)) return amountInr;
    return Math.min(amountInr, fromPaise(toRupeePaise(amountPaise, payment.currency)));
  }
  if (amountPaise === chargeBreakdownFromRupees(amountInr).totalPaise) return amountInr;
  if (payment.orderedAt && Date.parse(payment.orderedAt) < GST_SINCE) return fromPaise(amountPaise);
  return fromPaise(Math.round((amountPaise * 100) / (100 + GST_RATE_PERCENT)));
}

export function toSale(input: SaleInput, options: { now: Date; feeRate?: number; holdDays?: number }): Sale {
  const { payment, payout, refundRequest } = input;
  const price = salePriceInr(input.amountInr, payment);
  const fee = computeContributorEarnings(price, options.feeRate);
  const refunded =
    refundRequest === "refunded" || payment?.status === "refunded" || (payment?.refundedPaise ?? 0) > 0;
  const soldAt = payment?.paidAt ?? input.purchasedAt;
  const clearsAt = Date.parse(soldAt) + (options.holdDays ?? payoutHoldDays()) * DAY_MS;
  const undecided = refundRequest === "open" || refundRequest === "approved";

  let state: SaleState = "ready";
  if (refunded) state = "refunded";
  else if (payout) state = "paid";
  else if (undecided || !payment || options.now.getTime() < clearsAt) state = "on_hold";

  const timeOnly = state === "on_hold" && !undecided && payment !== null;
  return {
    purchaseId: input.purchaseId,
    experienceId: input.experienceId,
    guide: input.guide,
    soldAt,
    priceInr: payout?.priceInr ?? price,
    feeInr: payout?.feeInr ?? (refunded ? 0 : fee.feeInr),
    keepInr: payout?.keepInr ?? (refunded ? 0 : fee.netInr),
    state,
    readyOn: timeOnly ? new Date(clearsAt).toISOString() : null,
    paidOn: payout?.paidOn ?? null,
    refundedAfterPayment: refunded && payout !== null,
    owedBackInr: refunded && payout && !payout.recovered ? payout.keepInr : 0,
  };
}

export type PayoutTotals = {
  readyInr: number;
  onHoldInr: number;
  paidInr: number;
  /** Refunded sales are left out of the three below. */
  grossInr: number;
  feeInr: number;
  netInr: number;
  meetsMinimum: boolean;
  shortByInr: number;
};

export function payoutTotals(sales: readonly Sale[]): PayoutTotals {
  const sum = (rows: readonly Sale[], key: "priceInr" | "feeInr" | "keepInr") =>
    fromPaise(rows.reduce((total, row) => total + toPaise(row[key]), 0));
  const inState = (state: SaleState) => sales.filter((sale) => sale.state === state);
  const counted = sales.filter((sale) => sale.state !== "refunded");
  const readyInr = sum(inState("ready"), "keepInr");
  return {
    readyInr,
    onHoldInr: sum(inState("on_hold"), "keepInr"),
    paidInr: sum(inState("paid"), "keepInr"),
    grossInr: sum(counted, "priceInr"),
    feeInr: sum(counted, "feeInr"),
    netInr: sum(counted, "keepInr"),
    meetsMinimum: readyInr >= VAULT_PAYOUT_MIN_INR,
    shortByInr: fromPaise(Math.max(0, toPaise(VAULT_PAYOUT_MIN_INR) - toPaise(readyInr))),
  };
}

export type PayoutItem = { purchase_id: string; price_inr: number; fee_inr: number; keep_inr: number };

export type PayoutPlan =
  | { ok: true; items: PayoutItem[]; recovered: string[]; sentInr: number; deductedInr: number }
  | { ok: false; error: string };

export function owedBackTotal(sales: readonly Sale[]): number {
  return fromPaise(sales.reduce((total, sale) => total + toPaise(sale.owedBackInr), 0));
}

const CHANGED = "The sales have changed. Reload the page and check them again.";

/**
 * A payout covers the ready sales the person paying was shown, so a sale that
 * clears in between waits for the next one. Money owed back comes out of it.
 */
export function planPayout(
  sales: readonly Sale[],
  input: { purchaseIds: readonly string[]; expectedTotalInr: number; deductedInr: number },
): PayoutPlan {
  const wanted = new Set(input.purchaseIds);
  const chosen = sales.filter((sale) => sale.state === "ready" && wanted.has(sale.purchaseId));
  if (chosen.length !== input.purchaseIds.length) return { ok: false, error: CHANGED };
  const { readyInr, meetsMinimum } = payoutTotals(chosen);
  if (!meetsMinimum) {
    return { ok: false, error: `The ready total is under ${formatInr(VAULT_PAYOUT_MIN_INR)}.` };
  }
  if (toPaise(readyInr) !== toPaise(input.expectedTotalInr)) return { ok: false, error: CHANGED };

  const tax = toPaise(input.deductedInr);
  const taken = tax + toPaise(owedBackTotal(sales));
  if (!Number.isFinite(tax) || tax < 0 || taken >= toPaise(readyInr)) {
    return { ok: false, error: "What is taken out, including refunds owed back, must be less than the total." };
  }
  return {
    ok: true,
    items: chosen.map((sale) => ({
      purchase_id: sale.purchaseId,
      price_inr: sale.priceInr,
      fee_inr: sale.feeInr,
      keep_inr: sale.keepInr,
    })),
    recovered: sales.filter((sale) => sale.owedBackInr > 0).map((sale) => sale.purchaseId),
    sentInr: fromPaise(toPaise(readyInr) - taken),
    deductedInr: fromPaise(taken),
  };
}
