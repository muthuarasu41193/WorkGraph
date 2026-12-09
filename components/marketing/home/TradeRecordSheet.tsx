"use client"

import { useRef, useState, type KeyboardEvent } from "react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { SAMPLE_ENTRIES } from "./sample-content"

const PANEL_ID = "sample-entry-panel"

/**
 * One interview, written down. The trade tabs show that the Vault is not only
 * for software roles. Every entry is labelled as a sample.
 */
export function TradeRecordSheet() {
  const [index, setIndex] = useState(0)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const entry = SAMPLE_ENTRIES[index]

  function select(next: number, focus: boolean) {
    setIndex(next)
    if (focus) tabRefs.current[next]?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    const last = SAMPLE_ENTRIES.length - 1
    if (event.key === "ArrowRight") select(current === last ? 0 : current + 1, true)
    else if (event.key === "ArrowLeft") select(current === 0 ? last : current - 1, true)
    else if (event.key === "Home") select(0, true)
    else if (event.key === "End") select(last, true)
    else return
    event.preventDefault()
  }

  return (
    <div>
      <div role="tablist" aria-label="Sample entries by trade" className="flex gap-1 overflow-x-auto px-3 max-md:px-0">
        {SAMPLE_ENTRIES.map((item, i) => {
          const selected = i === index
          return (
            <button
              key={item.trade}
              ref={(node) => {
                tabRefs.current[i] = node
              }}
              id={`sample-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={PANEL_ID}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(i, false)}
              onKeyDown={(event) => handleKeyDown(event, i)}
              className={cn(
                "min-h-11 flex-none rounded-t-card border border-b-0 border-hairline px-4 text-sm transition-colors duration-base ease-exit",
                selected
                  ? "bg-surface-raised font-semibold shadow-[inset_0_3px_0_var(--accent)]"
                  : "bg-surface-sunken font-medium text-ink-muted hover:text-ink",
              )}
            >
              {item.trade}
            </button>
          )
        })}
      </div>
      <article
        id={PANEL_ID}
        role="tabpanel"
        aria-labelledby={`sample-tab-${index}`}
        className="relative rounded-card border border-hairline bg-surface-raised p-5 shadow-lg md:p-9"
      >
        <div className="flex flex-col items-start gap-4 md:flex-row-reverse md:justify-between">
          <p
            key={entry.trade}
            className="stamp-press inline-block flex-none rotate-[-7deg] rounded-control border-[3px] border-double border-accent px-3.5 py-1.5 text-base font-semibold text-accent"
          >
            Sample entry
          </p>
          <h3 className="max-w-[18ch] font-serif text-3xl font-semibold leading-tight">{entry.title}</h3>
        </div>
        <p className="mt-2 text-sm text-ink-muted">{entry.where}</p>
        <ul className="my-6 list-none">
          {entry.rounds.map((round) => (
            <li
              key={round.name}
              className="grid gap-1 border-t border-hairline py-3.5 md:grid-cols-[8.25rem_minmax(0,1fr)] md:gap-4"
            >
              <b className="text-sm font-semibold">{round.name}</b>
              <span>{round.detail}</span>
            </li>
          ))}
        </ul>
        <p className="border-l-[3px] border-accent pl-4 font-serif text-xl font-semibold leading-snug">{entry.tip}</p>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-ink pt-5">
          <p>
            <span className="font-serif text-3xl font-semibold tabular-nums">{entry.price}</span>{" "}
            <span className="text-sm text-ink-muted">one-time, set by the writer</span>
          </p>
          <Link
            href="/interview-vault"
            className="inline-flex min-h-11 items-center rounded-control border border-hairline bg-surface-raised px-4 text-sm font-semibold text-ink transition-colors duration-base ease-exit hover:bg-surface-sunken"
          >
            How the Vault works
          </Link>
        </div>
      </article>
    </div>
  )
}
