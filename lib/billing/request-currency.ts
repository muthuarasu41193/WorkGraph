import { headers } from "next/headers";

import { currencyFromHeaders, type ChargeCurrency } from "./currency";

/** The currency for the person this page or action is being served to. */
export async function requestCurrency(): Promise<ChargeCurrency> {
  return currencyFromHeaders(await headers());
}
