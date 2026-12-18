import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { SubscriptionView } from "@/components/billing/SubscriptionView"
import type { PassCheckoutOption } from "@/components/marketing/PassCheckout"
import { Text } from "@/components/ui/text"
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
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-8">
      <Text as="h1" role="title">
        Subscription and billing
      </Text>
      <Text role="body" className="mt-2 max-w-2xl text-ink-muted">
        Your plan, what you have used this month, and your payments.
      </Text>
      <div className="mt-6">
        <SubscriptionView view={view} options={options} checkoutAvailable={checkoutAvailable} priceNote={passPriceNote()} buyingOpen={buyingOpen} />
      </div>
    </main>
  )
}
