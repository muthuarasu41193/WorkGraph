"use client"

import Link from "next/link"

import { cn } from "@/lib/utils"

type Props = { applicationId: string } | { jobId: string }

/** The one entry to a Countdown and to a job's questions, used on job cards and tracker cards. */
export function PrepForThisLink(props: Props & { label?: string; className?: string; onFollow?: () => void }) {
  const query =
    "applicationId" in props
      ? `application=${encodeURIComponent(props.applicationId)}`
      : `job=${encodeURIComponent(props.jobId)}`
  const link = (href: string, text: string) => (
    <Link
      href={href}
      // These pages do real work per view, so they are not fetched ahead of a tap.
      prefetch={false}
      className="inline-flex min-h-11 items-center text-role-body-small text-accent"
      // Cards open on click and drag on pointer down; the link should do neither.
      onClick={(event) => {
        event.stopPropagation()
        props.onFollow?.()
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {text}
    </Link>
  )
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-3", props.className)}>
      {link(`/prep-pack/countdown?${query}`, props.label ?? "Prep for this")}
      {link(`/interview-vault/questions/for-job?${query}`, "Questions")}
    </span>
  )
}
