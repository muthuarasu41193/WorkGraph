import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { SubscriptionView } from "@/components/billing/SubscriptionView"
import type { PassCheckoutOption } from "@/components/marketing/PassCheckout"
import { PageContainer } from "@/components/ui/page-container"
import { PageHeader } from "@/components/ui/page-header"
import { getSessionUser } from "@/lib/auth/session-server"
import { loadAccountView } from "@/lib/billing/account-load"
import { razorpayKeyId, razorpayKeySecret } from "@/lib/billing/env"
import { passPriceNote } from "@/lib/billing/plans"
import { formatListedPrice } from "@/lib/billing/inr"
import { getPricingView } from "@/lib/plans/pricing-view"
import { requestBuyingOpen } from "@/lib/billing/request-region"

export const metadata: Metadata = { title: "Subscription", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function SubscriptionPage() {
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/account/subscription")

  // The user id comes from the session only. Nothing in the URL or body can name another account.
  const [view, pricing, buyingOpen] = await Promise.all([loadAccountView(user.id), getPricingView(), requestBuyingOpen()])
  const options: PassCheckoutOption[] = pricing.passes.map((pass) => ({
    id: pass.id,
    label: pass.label,
    priceLabel: formatListedPrice(pass.basePaise),
    basePaise: pass.basePaise,
    amountPaise: pass.amountPaise,
    currency: "INR",
  }))
  const checkoutAvailable = Boolean(razorpayKeyId() && razorpayKeySecret())

  return (
    <main>
      <PageContainer width="reading" className="py-8">
        <PageHeader title="Subscription and billing" description="Your plan, what you have used this month, and your payments." />
        <SubscriptionView view={view} options={options} checkoutAvailable={checkoutAvailable} priceNote={passPriceNote()} buyingOpen={buyingOpen} />
      </PageContainer>
    </main>
  )
}
