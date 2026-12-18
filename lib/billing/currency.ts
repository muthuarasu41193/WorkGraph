/**
 * Which currency a buyer is charged in: rupees in India, dollars everywhere else.
 * The server decides from the country the host attaches to the request. The browser never sends it.
 */

export type ChargeCurrency = "INR" | "USD";

/** Set by Vercel on every request and overwritten if a client sends its own. */
export const COUNTRY_HEADER = "x-vercel-ip-country";

/**
 * An unknown country is charged in rupees: every payment method works for rupee orders,
 * while dollar orders leave out UPI and netbanking.
 */
export function currencyForCountry(country: string | null | undefined): ChargeCurrency {
  const code = (country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "IN") return "INR";
  return "USD";
}

/**
 * Dollar checkout stays closed until International payments is active on the Razorpay account.
 * Set this to true to sell outside India; the dollar order path is already in place.
 */
export const INTERNATIONAL_CHECKOUT_OPEN = false;

export const CHECKOUT_CLOSED_MESSAGE = "Buying is available in India only for now.";

export function checkoutOpenFor(currency: ChargeCurrency): boolean {
  return currency === "INR" || INTERNATIONAL_CHECKOUT_OPEN;
}

export function currencyFromHeaders(headers: Pick<Headers, "get">): ChargeCurrency {
  return currencyForCountry(headers.get(COUNTRY_HEADER));
}
