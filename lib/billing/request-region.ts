import { headers } from "next/headers";

import { buyingOpenFrom } from "./region";

export async function requestBuyingOpen(): Promise<boolean> {
  return buyingOpenFrom(await headers());
}
