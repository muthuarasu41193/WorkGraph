import Link from "next/link"

import { cn } from "@/lib/utils"

type Props = { applicationId: string } | { jobId: string }

/** The one entry to a Countdown, used on job cards and tracker cards. */
export function PrepForThisLink(props: Props & { label?: string; className?: string }) {
  const query =
    "applicationId" in props
      ? `application=${encodeURIComponent(props.applicationId)}`
      : `job=${encodeURIComponent(props.jobId)}`
  return (
    <Link
      href={`/prep-pack/countdown?${query}`}
      // The page does real work per view, so it is not fetched ahead of a tap.
      prefetch={false}
      className={cn("inline-flex min-h-11 items-center text-role-body-small text-accent", props.className)}
      // Cards open on click and drag on pointer down; the link should do neither.
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {props.label ?? "Prep for this"}
    </Link>
  )
}
