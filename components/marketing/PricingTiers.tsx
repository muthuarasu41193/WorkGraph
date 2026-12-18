import { SeekerPricing } from "@/components/marketing/SeekerPricing";
import { passPriceNote } from "@/lib/billing/plans";
import { requestCurrency } from "@/lib/billing/request-currency";
import { getPricingView } from "@/lib/plans/pricing-view";

export async function PricingTiers({ signedIn }: { signedIn: boolean }) {
  const [pricing, currency] = await Promise.all([getPricingView(), requestCurrency()]);
  return (
    <SeekerPricing signedIn={signedIn} taxWording={passPriceNote(currency)} pricing={pricing} currency={currency} />
  );
}
