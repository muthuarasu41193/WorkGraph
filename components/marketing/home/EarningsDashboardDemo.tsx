"use client"

import { useEffect, useRef, useState } from "react"
import { formatInr } from "@/lib/billing/inr"
import {
  EARNINGS_RANGES,
  SAMPLE_ACTIVITY,
  SAMPLE_PAISE_PER_UNLOCK,
  SAMPLE_EARNINGS,
  SAMPLE_GUIDES,
  barHeightPercent,
  cumulativePaise,
  linePath,
  summarizeEarnings,
  type EarningsPoint,
  type EarningsRangeId,
} from "@/lib/marketing/sample-earnings"
import { cn } from "@/lib/utils"
import motion from "./EarningsDashboardDemo.module.css"

const COUNT_UP_MS = 1200
const ACTIVITY_MS = 2500
const RANGE_CYCLE_MS = 6000
const BAR_STAGGER_MS = 70
const VISIBLE_ACTIVITY = 3
const LINE_WIDTH = 100
const LINE_HEIGHT = 40

/** True once the dashboard has scrolled into view, so the animation is not spent off screen. */
/** Whole rupees, so the counting animation never flickers through paise. */
function formatRupees(paise: number): string {
  return formatInr(Math.round(paise / 100))
}

function useSeen() {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node || seen) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true)
      },
      { threshold: 0.2 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [seen])

  return { ref, seen }
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])

  return reduced
}

/** Counts from the number on screen to the target. Shows the target at once when motion is off. */
function useCountUp(target: number, run: boolean) {
  const [value, setValue] = useState(0)
  const current = useRef(0)

  useEffect(() => {
    if (!run) return
    const from = current.current
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / COUNT_UP_MS))
      current.current = Math.round(from + (target - from) * (1 - (1 - progress) ** 3))
      setValue(current.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, run])

  return run ? value : target
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-control bg-surface-sunken px-2.5 py-3 md:px-4">
      <dt className="text-sm text-ink-subtle">{label}</dt>
      <dd className="mt-1 font-serif text-lg font-semibold leading-tight tabular-nums md:text-3xl">{value}</dd>
    </div>
  )
}

function AxisLabels({ points }: { points: readonly EarningsPoint[] }) {
  return (
    <div className="mt-2 flex gap-1 md:gap-2" aria-hidden="true">
      {points.map((point) => (
        <span key={point.label} className="min-w-0 flex-1 text-center text-xs text-ink-subtle">
          {point.label.replace("Day ", "")}
        </span>
      ))}
    </div>
  )
}

function EarningsBars({ points, animate }: { points: readonly EarningsPoint[]; animate: boolean }) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(...points.map((point) => point.paise))
  const shown = points[active ?? points.length - 1] ?? points[points.length - 1]

  return (
    <div>
      <p className="text-sm text-ink-muted tabular-nums">
        <b className="font-semibold text-ink">{shown.label}:</b> {formatRupees(shown.paise)} from {shown.unlocks} unlocks
      </p>
      <div className="mt-3 flex h-44 items-end gap-1 border-b border-hairline md:gap-2" onMouseLeave={() => setActive(null)}>
        {points.map((point, index) => (
          <button
            key={point.label}
            type="button"
            aria-label={`${point.label}: ${formatRupees(point.paise)} from ${point.unlocks} unlocks`}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onClick={() => setActive(index)}
            className="group flex h-full min-w-0 flex-1 items-end focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span
              className={cn("block w-full rounded-t-sm bg-accent group-hover:bg-positive", animate && motion.growUp)}
              style={{ height: `${barHeightPercent(point.paise, max)}%`, animationDelay: `${index * BAR_STAGGER_MS}ms` }}
            />
          </button>
        ))}
      </div>
      <AxisLabels points={points} />
    </div>
  )
}

function TotalLine({ points, animate, playing }: { points: readonly EarningsPoint[]; animate: boolean; playing: boolean }) {
  const totals = cumulativePaise(points)
  const total = totals[totals.length - 1] ?? 0
  const line = linePath(totals, LINE_WIDTH, LINE_HEIGHT)

  return (
    <div>
      <p className="text-sm text-ink-muted tabular-nums">
        Reaches <b className="font-semibold text-ink">{formatRupees(total)}</b>
      </p>
      <div className="relative mt-3">
        <svg
          viewBox={`0 0 ${LINE_WIDTH} ${LINE_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Running total rising to ${formatRupees(total)}`}
          className={cn("block h-32 w-full overflow-visible border-b border-hairline text-accent", animate && motion.reveal)}
        >
          <path d={`${line} L${LINE_WIDTH},${LINE_HEIGHT} L0,${LINE_HEIGHT} Z`} fill="currentColor" fillOpacity={0.14} />
          <path d={line} fill="none" stroke="currentColor" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute right-0 top-0 size-2.5 -translate-y-1/2 translate-x-1/2" aria-hidden="true">
          <span className={cn("absolute inset-0 rounded-full bg-accent opacity-0", playing && motion.pulse)} />
          <span className="absolute inset-0 rounded-full bg-accent" />
        </span>
      </div>
    </div>
  )
}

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

function TopEntries({ animate }: { animate: boolean }) {
  return (
    <ul className="mt-3 border-t border-hairline">
      {SAMPLE_GUIDES.map((guide, index) => (
        <li key={guide.title} className="border-b border-hairline py-3">
          <div className="flex items-baseline justify-between gap-4">
            <span className="min-w-0">
              <b className="font-semibold">{guide.title}</b>
              <span className="block text-sm text-ink-subtle">{guide.place}</span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              <b className="font-semibold">{formatRupees(guide.paise)}</b>
              <span className="block text-sm text-ink-subtle">{guide.unlocks} unlocks</span>
            </span>
          </div>
          <div className="mt-2 h-1.5 bg-surface-sunken" aria-hidden="true">
            <span
              className={cn("block h-full bg-accent", animate && motion.growAcross)}
              style={{
                width: `${barHeightPercent(guide.unlocks, SAMPLE_GUIDES[0].unlocks)}%`,
                animationDelay: `${index * BAR_STAGGER_MS * 2}ms`,
              }}
            />
          </div>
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

  return (
    <div ref={ref} className="overflow-hidden rounded-card border border-hairline bg-surface-raised text-ink">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline px-4 py-4 md:px-6">
        <div>
          <b className="font-semibold">Your Vault earnings</b>
          <p className="text-sm text-ink-subtle">Example dashboard with made-up numbers</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Time range" className="flex gap-1 rounded-control bg-surface-sunken p-1">
            {EARNINGS_RANGES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={range === item.id}
                onClick={() => {
                  setRange(item.id)
                  setPicked(true)
                }}
                className={cn(
                  "min-h-11 rounded-control px-3 text-sm font-semibold transition-colors duration-base ease-exit focus-visible:outline-2 focus-visible:outline-accent",
                  range === item.id ? "bg-accent text-accent-ink" : "text-ink-muted hover:bg-surface-raised",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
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
            <TopEntries key={`${range}-${animate}`} animate={animate} />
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
