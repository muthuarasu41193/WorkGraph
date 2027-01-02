"use client"

import Link from "next/link"
import { useState } from "react"
import CopyShareLink from "@/components/vault/CopyShareLink"
import { formatDay } from "@/components/vault/SellerEarnings"
import { EARNINGS_RANGES, type EarningsRangeId } from "@/lib/marketing/sample-earnings"
import type { DashboardGuide, SellerDashboardData } from "@/lib/vault/seller-dashboard"
import {
  EarningsBars,
  RangePicker,
  Stat,
  TopList,
  TotalLine,
  countUnlocks,
  formatRupees,
  useReducedMotion,
} from "./earnings-parts"

const CAPTIONS: Record<EarningsRangeId, string> = {
  "30d": "Each day, last 30 days",
  "90d": "Each week, last 90 days, named by its last day",
  "12m": "Each month, last 12 months",
}

export type SellerDashboardProps = {
  data: SellerDashboardData
  guides: DashboardGuide[]
  /** The first day views were counted, as YYYY-MM-DD. */
  countedSince: string | null
  payoutsOpen: boolean
}

function count(value: number): string {
  return value.toLocaleString("en-IN")
}

function Today({ data }: { data: SellerDashboardData }) {
  const views = data.viewsKnown ? `, ${count(data.today.views)} ${data.today.views === 1 ? "view" : "views"}` : ""
  return (
    <p className="rounded-control border border-positive bg-positive-wash px-3 py-2 tabular-nums">
      <b className="font-semibold">Today:</b> {formatRupees(data.today.paise)} from {countUnlocks(data.today.unlocks)}
      {views}
    </p>
  )
}

function NoSales({ guides }: { guides: DashboardGuide[] }) {
  const live = guides.find((guide) => guide.live)
  return (
    <div className="mt-3 space-y-3 border-t border-hairline pt-3 text-sm text-ink-muted">
      <p>
        {live
          ? "No sales to show yet. Send your guide to someone preparing for this interview."
          : "No sales to show. None of your guides are on sale right now."}
      </p>
      {live ? <CopyShareLink path={`/interview-vault/${live.id}`} /> : null}
    </div>
  )
}

export function SellerDashboard({ data, guides, countedSince, payoutsOpen }: SellerDashboardProps) {
  const reduced = useReducedMotion()
  const [range, setRange] = useState<EarningsRangeId>("30d")
  // Real money is shown at once. The charts move only after the seller changes the range.
  const [picked, setPicked] = useState(false)

  const animate = picked && !reduced
  const { points, summary } = data.ranges[range]
  const caption = CAPTIONS[range]
  const label = EARNINGS_RANGES.find((item) => item.id === range)?.label ?? ""

  function pick(next: EarningsRangeId) {
    setRange(next)
    setPicked(true)
  }

  return (
    <div className="overflow-hidden rounded-card border border-hairline bg-surface-raised text-ink">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline px-4 py-4 md:px-6">
        <div>
          <h2 className="font-semibold">Your Vault earnings</h2>
          <p className="text-sm text-ink-subtle">What you keep from your guides. Refunded sales are left out.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <RangePicker range={range} onPick={pick} />
          <Link href="/interview-vault/dashboard" className="inline-flex min-h-11 items-center text-sm text-accent underline-offset-4 hover:underline">
            Seller dashboard
          </Link>
        </div>
      </div>

      <div className="px-4 py-5 md:px-6">
        <Today data={data} />
        <p className="mt-5 text-sm text-ink-subtle">Last {label}</p>
        <dl className={data.viewsKnown ? "mt-2 grid grid-cols-3 gap-2 md:gap-3" : "mt-2 grid grid-cols-2 gap-2 md:gap-3"}>
          <Stat label="You earned" value={formatRupees(summary.paise)} />
          <Stat label="Unlocks" value={count(summary.unlocks)} />
          {data.viewsKnown ? <Stat label="Views" value={count(summary.views)} /> : null}
        </dl>
        {data.viewsKnown && countedSince ? (
          <p className="mt-2 text-sm text-ink-subtle">Views are page opens, counted since {formatDay(countedSince)}.</p>
        ) : null}

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <section aria-label="Earnings per period">
            <h3 className="text-base font-semibold">Earnings per period</h3>
            <p className="mb-2 text-sm text-ink-subtle">{caption}</p>
            <EarningsBars key={`${range}-${animate}`} points={points} animate={animate} />
          </section>

          <section aria-label="Running total">
            <h3 className="text-base font-semibold">Running total</h3>
            <p className="mb-2 text-sm text-ink-subtle">How it adds up over this period</p>
            <TotalLine key={`${range}-${animate}`} points={points} animate={animate} playing={false} />
          </section>
        </div>

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <section aria-label="Top entries">
            <h3 className="text-base font-semibold">Top entries, last 30 days</h3>
            {data.topGuides.length > 0 ? (
              <TopList
                animate={animate}
                entries={data.topGuides.map((guide) => ({
                  key: guide.id,
                  title: guide.title,
                  note: guide.live ? "On sale" : "Not on sale",
                  paise: guide.paise,
                  unlocks: guide.unlocks,
                  href: `/interview-vault/${guide.id}`,
                }))}
              />
            ) : (
              <p className="mt-3 border-t border-hairline pt-3 text-sm text-ink-muted">No sales in the last 30 days.</p>
            )}
          </section>

          <section aria-label="Latest unlocks">
            <h3 className="text-base font-semibold">Latest unlocks</h3>
            {data.latest.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {data.latest.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 rounded-control border border-hairline px-3 py-2 text-sm">
                    <span className="min-w-0 break-words">
                      Someone unlocked <b className="font-semibold">{item.title}</b>
                      <span className="block text-ink-subtle">{formatDay(item.soldAt)}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-positive">+{formatRupees(item.paise)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <NoSales guides={guides} />
            )}
          </section>
        </div>
      </div>

      <p className="border-t border-hairline bg-surface-sunken px-4 py-3 text-sm text-ink-muted md:px-6">
        Amounts are after WorkGraph&apos;s fee, on the price before GST. A recent sale can still be refunded.
        {payoutsOpen ? "" : " Seller payouts are not open yet."}
      </p>
    </div>
  )
}
