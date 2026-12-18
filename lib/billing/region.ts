/**
 * Buying is open in India only. The host sets the visitor's country; an unknown country stays open
 * so nobody in India is turned away.
 */
export const COUNTRY_HEADER = "x-vercel-ip-country";

export const CHECKOUT_CLOSED_MESSAGE = "Buying is available in India only for now.";

export function buyingOpenFrom(headers: Headers): boolean {
  const country = (headers.get(COUNTRY_HEADER) ?? "").trim().toUpperCase();
  return country === "IN" || country === "XX" || !/^[A-Z]{2}$/.test(country);
}
