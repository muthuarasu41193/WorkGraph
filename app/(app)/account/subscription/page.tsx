import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { SubscriptionView } from "@/components/billing/SubscriptionView"
import type { PassCheckoutOption } from "@/components/marketing/PassCheckout"
import { Text } from "@/components/ui/text"
import { getSessionUser } from "@/lib/auth/session-server"
import { loadAccountView } from "@/lib/billing/account-load"
import { razorpayKeyId, razorpayKeySecret } from "@/lib/billing/env"
import { chargeAmount, passPriceNote } from "@/lib/billing/plans"
import { requestCurrency } from "@/lib/billing/request-currency"
import { formatUsdCents } from "@/lib/billing/usd"
import { getPricingView } from "@/lib/plans/pricing-view"

export const metadata: Metadata = { title: "Subscription", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function SubscriptionPage() {
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/account/subscription")

  // The user id comes from the session only. Nothing in the URL or body can name another account.
  const [view, pricing, currency] = await Promise.all([loadAccountView(user.id), getPricingView(), requestCurrency()])
  const options: PassCheckoutOption[] = pricing.passes.map((pass) => ({
    id: pass.id,
    label: pass.label,
    priceLabel: formatUsdCents(pass.usdCents),
    amountPaise: chargeAmount(pass, currency),
    currency,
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
        <SubscriptionView view={view} options={options} checkoutAvailable={checkoutAvailable} priceNote={passPriceNote(currency)} />
      </div>
    </main>
  )
}
