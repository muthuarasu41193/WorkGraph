"use client"

import { useState } from "react"

import { companyMark } from "@/lib/companies/marks"
import { initials } from "@/lib/jobs-search/format"
import { cn } from "@/lib/utils"

const SIZES = {
  sm: { tile: "size-8 text-role-caption", mark: "size-5", wide: "size-7" },
  md: { tile: "size-12 text-role-body", mark: "size-7", wide: "size-11" },
  lg: { tile: "size-16 text-role-subheading", mark: "size-9", wide: "size-14" },
} as const

/**
 * The mark that ships with the app, else the logo the job feed sent, else initials.
 * A logo is never guessed from part of a company name.
 */
export function CompanyLogo({
  company,
  logoUrl,
  size = "md",
}: {
  company: string
  logoUrl?: string | null
  size?: keyof typeof SIZES
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const mark = companyMark(company)
  const src = !mark && logoUrl?.startsWith("https://") && logoUrl !== failed ? logoUrl : null

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-control border border-hairline font-medium text-ink-muted",
        mark || src ? "bg-[var(--logo-tile)]" : "bg-surface-sunken",
        SIZES[size].tile,
      )}
      aria-hidden
    >
      {mark ? (
        <span className="flex" style={{ color: mark.color }}>
          <mark.Icon className={SIZES[size][mark.wide ? "wide" : "mark"]} color="currentColor" title="" />
        </span>
      ) : src ? (
        // The feed's logo is shown straight from the address the feed sent.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-contain"
          onError={() => setFailed(src)}
          ref={(node) => {
            // An image that failed before the page became interactive fires no error event.
            if (node?.complete && node.naturalWidth === 0) setFailed(src)
          }}
        />
      ) : (
        initials(company)
      )}
    </span>
  )
}
