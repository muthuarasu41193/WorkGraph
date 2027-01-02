"use client"

/** The pieces shared by the homepage example and a seller's own earnings dashboard. */

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { formatInr } from "@/lib/billing/inr"
import {
  EARNINGS_RANGES,
  barHeightPercent,
  cumulativePaise,
  linePath,
  type EarningsPoint,
  type EarningsRangeId,
} from "@/lib/marketing/sample-earnings"
import { cn } from "@/lib/utils"
import motion from "./EarningsDashboardDemo.module.css"

const COUNT_UP_MS = 1200
const BAR_STAGGER_MS = 70
/** The whole chart finishes growing in about the same time, however many bars it has. */
const BAR_STAGGER_TOTAL_MS = 840
const LINE_WIDTH = 100
const LINE_HEIGHT = 40

/** Whole rupees, so the counting animation never flickers through paise. */
export function formatRupees(paise: number): string {
  return formatInr(Math.round(paise / 100))
}

export function countUnlocks(unlocks: number): string {
  return `${unlocks.toLocaleString("en-IN")} ${unlocks === 1 ? "unlock" : "unlocks"}`
}

/** True once the dashboard has scrolled into view, so the animation is not spent off screen. */
export function useSeen() {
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

export function useReducedMotion() {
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
export function useCountUp(target: number, run: boolean) {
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

export function RangePicker({ range, onPick }: { range: EarningsRangeId; onPick: (range: EarningsRangeId) => void }) {
  return (
    <div role="group" aria-label="Time range" className="flex gap-1 rounded-control bg-surface-sunken p-1">
      {EARNINGS_RANGES.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={range === item.id}
          onClick={() => onPick(item.id)}
          className={cn(
            "min-h-11 rounded-control px-3 text-sm font-semibold transition-colors duration-base ease-exit focus-visible:outline-2 focus-visible:outline-accent",
            range === item.id ? "bg-accent text-accent-ink" : "text-ink-muted hover:bg-surface-raised",
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-control bg-surface-sunken px-2.5 py-3 md:px-4">
      <dt className="text-sm text-ink-subtle">{label}</dt>
      <dd className="mt-1 font-serif text-lg font-semibold leading-tight tabular-nums md:text-3xl">{value}</dd>
    </div>
  )
}

/** Every label would overlap on a long series, so only every nth one is written, counted from the newest. */
function labelStep(count: number): number {
  if (count > 20) return 7
  return count > 12 ? 3 : 1
}

function AxisLabels({ points }: { points: readonly EarningsPoint[] }) {
  const step = labelStep(points.length)
  return (
    <div className={cn("mt-2 flex", step > 1 ? "gap-px md:gap-1" : "gap-1 md:gap-2")} aria-hidden="true">
      {points.map((point, index) => (
        <span key={point.label} className="flex min-w-0 flex-1 justify-center whitespace-nowrap text-xs text-ink-subtle">
          {(points.length - 1 - index) % step === 0 ? point.label.replace("Day ", "") : ""}
        </span>
      ))}
    </div>
  )
}

export function EarningsBars({ points, animate }: { points: readonly EarningsPoint[]; animate: boolean }) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(...points.map((point) => point.paise))
  const shown = points[active ?? points.length - 1] ?? points[points.length - 1]
  const dense = points.length > 12
  const stagger = Math.min(BAR_STAGGER_MS, BAR_STAGGER_TOTAL_MS / points.length)

  return (
    <div>
      <p className="text-sm text-ink-muted tabular-nums">
        <b className="font-semibold text-ink">{shown.label}:</b> {formatRupees(shown.paise)} from{" "}
        {countUnlocks(shown.unlocks)}
      </p>
      <div
        className={cn("mt-3 flex h-44 items-end border-b border-hairline", dense ? "gap-px md:gap-1" : "gap-1 md:gap-2")}
        onMouseLeave={() => setActive(null)}
      >
        {points.map((point, index) => (
          <button
            key={point.label}
            type="button"
            // A long series is one tab stop, moved through with the arrow keys.
            tabIndex={!dense || index === (active ?? points.length - 1) ? 0 : -1}
            onKeyDown={(event) => {
              const move = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0
              const next = move ? event.currentTarget.parentElement?.children[index + move] : undefined
              if (!(next instanceof HTMLElement)) return
              event.preventDefault()
              next.focus()
            }}
            aria-label={`${point.label}: ${formatRupees(point.paise)} from ${countUnlocks(point.unlocks)}`}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onClick={() => setActive(index)}
            className="group flex h-full min-w-0 flex-1 items-end focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span
              className={cn("block w-full rounded-t-sm bg-accent group-hover:bg-positive", animate && motion.growUp)}
              style={{ height: `${barHeightPercent(point.paise, max)}%`, animationDelay: `${index * stagger}ms` }}
            />
          </button>
        ))}
      </div>
      <AxisLabels points={points} />
    </div>
  )
}

export function TotalLine({
  points,
  animate,
  playing,
}: {
  points: readonly EarningsPoint[]
  animate: boolean
  playing: boolean
}) {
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
        {/* With nothing earned the line lies flat, so there is no peak to mark. */}
        {total > 0 ? (
          <span className="absolute right-0 top-0 size-2.5 -translate-y-1/2 translate-x-1/2" aria-hidden="true">
            <span className={cn("absolute inset-0 rounded-full bg-accent opacity-0", playing && motion.pulse)} />
            <span className="absolute inset-0 rounded-full bg-accent" />
          </span>
        ) : null}
      </div>
    </div>
  )
}

export type TopEntry = {
  key: string
  title: string
  note: string
  paise: number
  unlocks: number
  href?: string
}

export function TopList({ entries, animate }: { entries: readonly TopEntry[]; animate: boolean }) {
  const most = Math.max(0, ...entries.map((entry) => entry.unlocks))
  return (
    <ul className="mt-3 border-t border-hairline">
      {entries.map((entry, index) => (
        <li key={entry.key} className="border-b border-hairline py-3">
          <div className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 break-words">
              {entry.href ? (
                <Link href={entry.href} className="font-semibold underline-offset-4 hover:underline">
                  {entry.title}
                </Link>
              ) : (
                <b className="font-semibold">{entry.title}</b>
              )}
              <span className="block text-sm text-ink-subtle">{entry.note}</span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              <b className="font-semibold">{formatRupees(entry.paise)}</b>
              <span className="block text-sm text-ink-subtle">{countUnlocks(entry.unlocks)}</span>
            </span>
          </div>
          <div className="mt-2 h-1.5 bg-surface-sunken" aria-hidden="true">
            <span
              className={cn("block h-full bg-accent", animate && motion.growAcross)}
              style={{
                width: `${barHeightPercent(entry.unlocks, most)}%`,
                animationDelay: `${index * BAR_STAGGER_MS * 2}ms`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
