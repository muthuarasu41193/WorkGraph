"use client"

import { useState } from "react"

import { initials } from "@/lib/jobs-search/format"
import { cn } from "@/lib/utils"

const BRANDFETCH_CLIENT_ID = process.env.NEXT_PUBLIC_BRANDFETCH_CLIENT_ID

const SIZES = {
  md: "size-12 text-role-body",
  lg: "size-16 text-role-subheading",
} as const

/**
 * The logo the job feed sent, else the logo service's logo for the company's website, else initials.
 * A logo is never guessed from the company name.
 */
export function CompanyLogo({
  company,
  logoUrl,
  domain,
  size = "md",
}: {
  company: string
  logoUrl?: string | null
  domain?: string | null
  size?: keyof typeof SIZES
}) {
  const [failed, setFailed] = useState<string[]>([])
  const sources = [
    logoUrl?.startsWith("https://") ? logoUrl : null,
    domain && BRANDFETCH_CLIENT_ID
      ? `https://cdn.brandfetch.io/domain/${encodeURIComponent(domain)}/w/128/h/128/fallback/404/icon?c=${BRANDFETCH_CLIENT_ID}`
      : null,
  ].filter((src): src is string => Boolean(src))
  const src = sources.find((item) => !failed.includes(item))
  const drop = (item: string) => setFailed((current) => (current.includes(item) ? current : [...current, item]))

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-control border border-hairline bg-surface-sunken font-medium text-ink-muted",
        SIZES[size],
      )}
      aria-hidden
    >
      {src ? (
        // The logo service requires its images to be loaded straight from its own address.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          referrerPolicy="origin"
          className="size-full bg-surface-raised object-contain"
          onError={() => drop(src)}
          ref={(node) => {
            // An image that failed before the page became interactive fires no error event.
            if (node?.complete && node.naturalWidth === 0) drop(src)
          }}
        />
      ) : (
        initials(company)
      )}
    </span>
  )
}
