/**
 * The signed-in seller's dashboard at the top of the homepage. Server only:
 * the seller id passed in must come from the session.
 */

import { logRouteError } from "@/lib/security/log"
import { createSupabaseAdminClient } from "@/lib/supabase-admin"
import { payoutsEnabled } from "@/lib/vault/payouts"
import { loadSellerEarnings } from "@/lib/vault/payouts-store"
import { buildSellerDashboard, indiaDay, type DashboardGuide } from "@/lib/vault/seller-dashboard"
import { loadSellerGuides, loadViewDays } from "@/lib/vault/seller-dashboard-store"
import { cn } from "@/lib/utils"
import { SellerDashboard } from "./SellerDashboard"

/** Covers the twelve months shown. */
const VIEW_HISTORY_MS = 366 * 86_400_000
const SECTION = "bg-vault-surface py-6 md:py-10"
const WIDTH = "mx-auto w-full max-w-[75rem] px-4 md:px-8"

/** Empty for anyone who is not a seller, and when the guides cannot be read. */
export async function loadHomeSellerGuides(sellerId: string): Promise<DashboardGuide[]> {
  const admin = createSupabaseAdminClient()
  if (!admin) return []
  try {
    return await loadSellerGuides(admin, sellerId)
  } catch (error) {
    logRouteError("home/seller-guides", error)
    return []
  }
}

function Notice({ children }: { children: string }) {
  return (
    <section className={SECTION}>
      <div className={WIDTH}>
        <p role="status" className="min-h-24 rounded-card border border-hairline bg-surface-raised p-4 text-ink">
          {children}
        </p>
      </div>
    </section>
  )
}

export function SellerHomeDashboardLoading() {
  return <Notice>Loading your sales…</Notice>
}

async function loadDashboard(sellerId: string, guides: DashboardGuide[]) {
  const admin = createSupabaseAdminClient()
  if (!admin) return null
  const now = new Date()
  const since = indiaDay(new Date(now.getTime() - VIEW_HISTORY_MS))
  try {
    const [earnings, views] = await Promise.all([
      loadSellerEarnings(admin, sellerId, now),
      // Sales still show if views cannot be read.
      loadViewDays(admin, guides.map((guide) => guide.id), since).catch((error) => {
        logRouteError("home/seller-views", error)
        return null
      }),
    ])
    return {
      data: buildSellerDashboard({ sales: earnings.sales, guides, views: views?.days ?? null, now }),
      countedSince: views?.countedSince ?? null,
    }
  } catch (error) {
    logRouteError("home/seller-dashboard", error)
    return null
  }
}

export async function SellerHomeDashboard({ sellerId, guides }: { sellerId: string; guides: DashboardGuide[] }) {
  const dashboard = await loadDashboard(sellerId, guides)
  // Never zeros in place of sales that could not be read.
  if (!dashboard) return <Notice>Your sales could not be loaded. Refresh the page to try again.</Notice>

  return (
    <section aria-label="Your Vault earnings" className={cn(SECTION)}>
      <div className={WIDTH}>
        <SellerDashboard
          data={dashboard.data}
          guides={guides}
          countedSince={dashboard.countedSince}
          payoutsOpen={payoutsEnabled()}
        />
      </div>
    </section>
  )
}
