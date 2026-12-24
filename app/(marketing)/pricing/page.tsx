import type { Metadata } from "next"
import { PricingTiers } from "@/components/marketing/PricingTiers"
import { PageContainer } from "@/components/ui/page-container"
import { PageHeader } from "@/components/ui/page-header"
import { getSessionUser } from "@/lib/auth/session-server"

export const metadata: Metadata = { title: "Pricing" }
export const dynamic = "force-dynamic"

export default async function PricingPage() {
  const session = await getSessionUser()
  return (
    <main id="main-content" tabIndex={-1}>
      <PageContainer className="py-8">
          <PageHeader
            title="Pricing for job seekers"
            description="Start free. Buy a WorkGraph Pass when you want unlimited cover letters and resume tailoring. Passes are one-time payments through Razorpay, charged in Indian rupees plus 18% GST. Buying is available in India only for now. They do not auto-renew."
          />
          <PricingTiers signedIn={Boolean(session)} />
      </PageContainer>
    </main>
  )
}
