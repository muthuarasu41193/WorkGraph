"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { SAMPLE_REQUIREMENTS } from "./sample-content"

const TOTAL = SAMPLE_REQUIREMENTS.length

/**
 * A worked example of the resume match. The visitor can mark a missing item as
 * "I have this" to see the coverage change. Nothing here reads a real resume.
 */
export function ResumeMatchDemo() {
  const [confirmed, setConfirmed] = useState<ReadonlySet<number>>(new Set())
  const alreadyCovered = SAMPLE_REQUIREMENTS.filter((item) => item.resumeLine !== null).length
  const covered = alreadyCovered + confirmed.size

  function confirm(index: number) {
    setConfirmed((previous) => new Set(previous).add(index))
  }

  return (
    <div className="overflow-hidden rounded-card border border-hairline bg-surface-raised">
      <div className="flex items-center justify-between gap-4 border-b border-hairline px-6 py-4">
        <div>
          <b className="font-semibold">Industrial electrician</b>
          <p className="text-sm text-ink-subtle">Sample posting, fictional company</p>
        </div>
        <b className="tabular-nums" aria-live="polite">
          {covered} of {TOTAL} covered
        </b>
      </div>
      <div className="h-1.5 bg-surface-sunken" aria-hidden="true">
        <span
          className="block h-full origin-left bg-positive transition-transform duration-slow ease-standard"
          style={{ transform: `scaleX(${covered / TOTAL})` }}
        />
      </div>
      <ul>
        {SAMPLE_REQUIREMENTS.map((item, index) => {
          const isCovered = item.resumeLine !== null || confirmed.has(index)
          return (
            <li
              key={item.label}
              className={cn(
                "grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-3 border-b border-hairline px-4 py-3.5 last:border-b-0 md:grid-cols-[1.5rem_minmax(0,1fr)_auto] md:px-6",
                !isCovered && "bg-highlight-wash",
              )}
            >
              <span
                aria-label={isCovered ? "Covered" : "Missing"}
                className={cn("font-semibold", isCovered ? "text-positive" : "text-caution")}
              >
                {isCovered ? "✓" : "!"}
              </span>
              <div>
                {item.label}
                <p className="text-sm text-ink-subtle">
                  {item.resumeLine !== null
                    ? `Your resume: "${item.resumeLine}"`
                    : confirmed.has(index)
                      ? "Confirmed by you. Describe your experience before it is added."
                      : "Not found in your resume"}
                </p>
              </div>
              {!isCovered ? (
                <button
                  type="button"
                  onClick={() => confirm(index)}
                  className="col-start-2 min-h-11 justify-self-start rounded-control border border-caution bg-surface-raised px-3.5 text-sm font-semibold transition-colors duration-base ease-exit hover:bg-surface-sunken md:col-start-auto"
                >
                  I have this
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
