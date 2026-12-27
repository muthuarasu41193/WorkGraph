"use client"

import { PrepForThisLink } from "@/components/prep-pack/PrepForThisLink"
import { trackVaultLink } from "@/components/vault/prep/trackLink"

/** The tracker's interview prompt: the same links, counted when followed from there. */
export function TrackedPrepLink({ applicationId }: { applicationId: string }) {
  return (
    <PrepForThisLink applicationId={applicationId} label="Prepare now" onFollow={() => trackVaultLink("tracker_interview")} />
  )
}
