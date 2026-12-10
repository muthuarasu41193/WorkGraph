import { SeekerPricing } from "@/components/marketing/SeekerPricing";
import { PASS_TAX_WORDING_TODO } from "@/lib/billing/plans";
import { LIMITS } from "@/lib/subscription";

export function PricingTiers({ signedIn }: { signedIn: boolean }) {
  return (
    <SeekerPricing
      signedIn={signedIn}
      taxWording={PASS_TAX_WORDING_TODO}
      limits={{
        freeCoverLettersPerMonth: LIMITS.free.coverLettersPerMonth,
        freeTailoringPerMonth: LIMITS.free.tailoringPerMonth,
        proCoverLettersPerMonth: LIMITS.pro.coverLettersPerMonth,
      }}
      // TODO(data) pass annualPlan when a yearly Pass amount is published
      annualPlan={null}
    />
  );
}
