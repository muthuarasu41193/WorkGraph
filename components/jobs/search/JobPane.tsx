"use client"

import Link from "next/link"

import { JobAiTools } from "@/components/jobs/JobAiTools"
import { JobDescription } from "@/components/jobs/JobDescription"
import { JobHeader } from "@/components/jobs/JobHeader"
import { JobTabs } from "@/components/jobs/JobTabs"
import { MatchBreakdown } from "@/components/jobs/MatchBreakdown"
import { TrustIndicator } from "@/components/product/TrustIndicator"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { toast } from "@/hooks/use-toast"
import { jobCardView } from "@/lib/job-feed"
import type { ViewerFit } from "@/lib/jobs-search/fit"
import { toCard } from "@/lib/jobs-search/format"
import type { JobItem } from "@/lib/jobs-search/types"

import type { RowState } from "./JobList"
import { useJobDescription } from "./useJobDescription"
import { PrepForThisLink } from "@/components/prep-pack/PrepForThisLink"

async function copyLink(id: string) {
  const url = `${window.location.origin}/jobs/${encodeURIComponent(id)}`
  try {
    await navigator.clipboard.writeText(url)
    toast({ title: "Link copied", description: url, variant: "success" })
  } catch {
    toast({ title: "Could not copy the link", variant: "error" })
  }
}

export function JobPane({
  job,
  state,
  tailorHref,
  userId,
  viewer,
  onApply,
  onSave,
  onDismiss,
}: {
  job: JobItem
  state: RowState
  tailorHref: string | null
  userId: string | null
  viewer: ViewerFit | null
  onApply: () => void
  onSave: () => void
  onDismiss: () => void
}) {
  const { text, failed } = useJobDescription(job)
  const view = jobCardView({ ...toCard(job), description: text ?? "" })
  return (
    <article aria-label={`${job.title} at ${job.company}`} className="max-w-4xl p-5 xl:p-8">
      <JobHeader job={job}>
        {view.stale ? (
          <p className="mt-3 rounded-card bg-caution-wash p-3 text-role-body-small text-ink">
            Posted over 30 days ago, so it may be closed. Applying is turned off.
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" className="min-h-11" disabled={view.stale || !job.applyUrl} onClick={onApply}>
            {state.applied ? "Apply again" : view.applyLabel}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={onSave} aria-pressed={state.saved}>
            {state.saved ? "Saved" : "Save"}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void copyLink(job.id)}>
            Copy link
          </Button>
          <PrepForThisLink jobId={job.id} className="px-2" />
          <Button type="button" variant="ghost" className="min-h-11" onClick={onDismiss}>
            Not interested
          </Button>
        </div>
      </JobHeader>

      {view.trust && text !== null ? (
        <div className="mt-4">
          <TrustIndicator {...view.trust} />
        </div>
      ) : null}

      <div className="mt-6">
        <JobTabs key={job.id} job={job}>
        <MatchBreakdown job={job} viewer={viewer} tailorHref={tailorHref} />

      <section className="mt-6">
        <Text as="h3" role="subheading">About the job</Text>
        {failed || text === null ? (
          <Text role="body" className="mt-2" aria-busy={!failed}>
            {failed ? "The description could not be loaded. Open the full page to read it." : "Loading the description…"}
          </Text>
        ) : (
          <JobDescription raw={text} empty="No description is stored for this listing." />
        )}
        <Link href={`/jobs/${encodeURIComponent(job.id)}`} className="mt-3 inline-flex min-h-11 items-center text-role-body-small text-accent">
          Open the full page
        </Link>
      </section>

      <div className="mt-6">
        <JobAiTools key={job.id} jobId={job.id} userId={userId} />
      </div>
        </JobTabs>
      </div>
    </article>
  )
}
