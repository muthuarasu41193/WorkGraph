"use client"

import { useEffect, useState } from "react"
import {
  EARNINGS_RANGES,
  SAMPLE_ACTIVITY,
  SAMPLE_PAISE_PER_UNLOCK,
  SAMPLE_EARNINGS,
  SAMPLE_GUIDES,
  summarizeEarnings,
  type EarningsRangeId,
} from "@/lib/marketing/sample-earnings"
import { cn } from "@/lib/utils"
import motion from "./EarningsDashboardDemo.module.css"
import {
  EarningsBars,
  RangePicker,
  Stat,
  TopList,
  TotalLine,
  formatRupees,
  useCountUp,
  useReducedMotion,
  useSeen,
} from "./earnings-parts"

const ACTIVITY_MS = 2500
const RANGE_CYCLE_MS = 6000
const VISIBLE_ACTIVITY = 3

function Activity({ running }: { running: boolean }) {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setTick((previous) => previous + 1), ACTIVITY_MS)
    return () => window.clearInterval(timer)
  }, [running])

  const events = Array.from({ length: VISIBLE_ACTIVITY }, (_, index) => {
    const sequence = tick + VISIBLE_ACTIVITY - 1 - index
    return { sequence, ...SAMPLE_ACTIVITY[sequence % SAMPLE_ACTIVITY.length] }
  })

  return (
    <ul className="mt-3 space-y-2">
      {events.map((event, index) => (
        <li
          key={event.sequence}
          className={cn(
            "flex items-center justify-between gap-3 rounded-control border border-hairline px-3 py-2 text-sm",
            index === 0 && "border-positive bg-positive-wash",
            index === 0 && tick > 0 && motion.slideIn,
          )}
        >
          <span className="min-w-0">
            A reader in {event.reader} unlocked <b className="font-semibold">{event.title}</b>
          </span>
          <span className="shrink-0 font-semibold tabular-nums text-positive">
            +{formatRupees(SAMPLE_PAISE_PER_UNLOCK)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** A worked example of the seller dashboard. Every number on it is invented. */
export function EarningsDashboardDemo() {
  const { ref, seen } = useSeen()
  const reduced = useReducedMotion()
  const [range, setRange] = useState<EarningsRangeId>("30d")
  const [paused, setPaused] = useState(false)
  const [picked, setPicked] = useState(false)

  const animate = seen && !reduced
  const playing = animate && !paused
  const points = SAMPLE_EARNINGS[range]
  const summary = summarizeEarnings(points)
  const paise = useCountUp(summary.paise, animate)
  const unlocks = useCountUp(summary.unlocks, animate)
  const views = useCountUp(summary.views, animate)
  const caption = EARNINGS_RANGES.find((item) => item.id === range)?.caption

  // Walk through the ranges until the visitor picks one, so the graphs keep moving.
  useEffect(() => {
    if (!playing || picked) return
    const timer = window.setTimeout(() => {
      const next = EARNINGS_RANGES.findIndex((item) => item.id === range) + 1
      setRange(EARNINGS_RANGES[next % EARNINGS_RANGES.length].id)
    }, RANGE_CYCLE_MS)
    return () => window.clearTimeout(timer)
  }, [playing, picked, range])

  function toggle() {
    setPaused((previous) => !previous)
    setPicked(false)
  }

  function pick(next: EarningsRangeId) {
    setRange(next)
    setPicked(true)
  }

  return (
    <div ref={ref} className="overflow-hidden rounded-card border border-hairline bg-surface-raised text-ink">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline px-4 py-4 md:px-6">
        <div>
          <b className="font-semibold">Your Vault earnings</b>
          <p className="text-sm text-ink-subtle">Example dashboard with made-up numbers</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <RangePicker range={range} onPick={pick} />
          {reduced ? null : (
            <button type="button" onClick={toggle} className="min-h-11 text-sm text-accent underline-offset-4 hover:underline">
              {paused ? "Play animation" : "Pause animation"}
            </button>
          )}
        </div>
      </div>

      <div className="px-4 py-5 md:px-6">
        <dl className="grid grid-cols-3 gap-2 md:gap-3">
          <Stat label="You earned" value={formatRupees(paise)} />
          <Stat label="Unlocks" value={unlocks.toLocaleString("en-US")} />
          <Stat label="Views" value={views.toLocaleString("en-US")} />
        </dl>

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <section aria-label="Earnings per period">
            <h3 className="text-base font-semibold">Earnings per period</h3>
            <p className="mb-2 text-sm text-ink-subtle">{caption}</p>
            <EarningsBars key={`${range}-${animate}`} points={points} animate={animate} />
          </section>

          <section aria-label="Running total">
            <h3 className="text-base font-semibold">Running total</h3>
            <p className="mb-2 text-sm text-ink-subtle">How it adds up while you do other things</p>
            <TotalLine key={`${range}-${animate}`} points={points} animate={animate} playing={playing} />
          </section>
        </div>

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <section aria-label="Top entries">
            <h3 className="text-base font-semibold">Top entries, last 30 days</h3>
            <TopList
              key={`${range}-${animate}`}
              animate={animate}
              entries={SAMPLE_GUIDES.map((guide) => ({
                key: guide.title,
                title: guide.title,
                note: guide.place,
                paise: guide.paise,
                unlocks: guide.unlocks,
              }))}
            />
          </section>

          <section aria-label="Latest unlocks">
            <h3 className="text-base font-semibold">Latest unlocks</h3>
            <Activity running={playing} />
          </section>
        </div>
      </div>

      <p className="border-t border-hairline bg-surface-sunken px-4 py-3 text-sm text-ink-muted md:px-6">
        These are made-up numbers to show how the dashboard works, not a promise of earnings. Amounts are after
        WorkGraph&apos;s fee. Seller payouts are not open yet. Company names show the kind of interview you could write
        about; WorkGraph is not affiliated with or endorsed by them. Share your own experience, never questions covered
        by an NDA.
      </p>
    </div>
  )
}
