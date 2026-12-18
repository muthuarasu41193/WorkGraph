import { SeekerPricing } from "@/components/marketing/SeekerPricing";
import { passPriceNote } from "@/lib/billing/plans";
import { requestBuyingOpen } from "@/lib/billing/request-region";
import { getPricingView } from "@/lib/plans/pricing-view";

export async function PricingTiers({ signedIn }: { signedIn: boolean }) {
  const pricing = await getPricingView();
  return <SeekerPricing signedIn={signedIn} taxWording={passPriceNote()} pricing={pricing} buyingOpen={await requestBuyingOpen()} />;
}
