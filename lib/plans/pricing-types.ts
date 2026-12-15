/** What the pricing page needs, as plain data. No server imports, so client components can use the types. */

export type PricingPass = {
  /** Plan key. Checkout sends this; the server decides the price. */
  id: string;
  label: string;
  days: number;
  usdCents: number;
  /** Rupees Razorpay charges, in paise. Shown to the buyer and checked against the server's order. */
  amountPaise: number;
  coverLettersPerMonth: number;
  tailoringPerMonth: number;
};

export type PricingView = {
  free: { name: string; description: string; coverLettersPerMonth: number; tailoringPerMonth: number } | null;
  /** Shortest Pass first. */
  passes: PricingPass[];
  pro: { name: string; coverLettersPerMonth: number } | null;
};
