"use client"

import { useState, type KeyboardEvent } from "react"
import { cn } from "@/lib/utils"
import { SAMPLE_LETTER } from "./sample-content"

const FIRST_SOURCE = (() => {
  for (const paragraph of SAMPLE_LETTER) {
    for (const segment of paragraph) if (segment.kind === "claim") return segment.source
  }
  return ""
})()

/**
 * A sample letter whose claims can be selected to show the resume line behind
 * each one. The text is fixed sample copy, not generated on the page.
 */
export function CoverLetterDemo() {
  const [source, setSource] = useState(FIRST_SOURCE)

  function handleKeyDown(event: KeyboardEvent<HTMLSpanElement>, next: string) {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    setSource(next)
  }

  return (
    <div className="overflow-hidden rounded-card border border-hairline bg-surface-raised">
      <div className="space-y-4 px-5 py-6 font-serif text-lg font-semibold leading-8 md:px-11 md:py-10">
        {SAMPLE_LETTER.map((paragraph, pIndex) => (
          <p key={pIndex}>
            {paragraph.map((segment, sIndex) =>
              segment.kind === "text" ? (
                <span key={sIndex}>{segment.text}</span>
              ) : (
                <span
                  key={sIndex}
                  role="button"
                  tabIndex={0}
                  aria-pressed={source === segment.source}
                  onClick={() => setSource(segment.source)}
                  onKeyDown={(event) => handleKeyDown(event, segment.source)}
                  className={cn(
                    "cursor-pointer underline decoration-accent decoration-2 underline-offset-[6px]",
                    source === segment.source && "bg-accent-wash",
                  )}
                >
                  {segment.text}
                </span>
              ),
            )}
          </p>
        ))}
      </div>
      <div className="grid gap-1 border-t border-hairline bg-surface px-5 py-5 text-[15px] md:grid-cols-[9.375rem_minmax(0,1fr)] md:gap-4 md:px-6">
        <b className="font-semibold">From your resume</b>
        <span aria-live="polite">{source}</span>
      </div>
    </div>
  )
}
