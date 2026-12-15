import { SeekerPricing } from "@/components/marketing/SeekerPricing";
import { PASS_TAX_WORDING_TODO } from "@/lib/billing/plans";
import { getPricingView } from "@/lib/plans/pricing-view";

export async function PricingTiers({ signedIn }: { signedIn: boolean }) {
  const pricing = await getPricingView();
  return <SeekerPricing signedIn={signedIn} taxWording={PASS_TAX_WORDING_TODO} pricing={pricing} />;
}
