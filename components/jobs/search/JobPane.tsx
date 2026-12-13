"use client"

import Link from "next/link"

import { CompanyLogo } from "@/components/jobs/CompanyLogo"
import { TrustIndicator } from "@/components/product/TrustIndicator"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { toast } from "@/hooks/use-toast"
import { formatJobSource } from "@/lib/job-card-data"
import { jobCardView } from "@/lib/job-feed"
import { sanitizeJobDescription } from "@/lib/job-summary"
import { JOB_TYPES, LEVELS, WORK_MODES } from "@/lib/jobs-search/filters"
import { ageLabel, payLabel, toCard } from "@/lib/jobs-search/format"
import type { JobItem } from "@/lib/jobs-search/types"

import type { RowState } from "./JobList"
import { useJobDescription } from "./useJobDescription"

function SkillList({ title, skills, className }: { title: string; skills: string[]; className: string }) {
  if (!skills.length) return null
  return (
    <div>
      <p className="text-role-caption text-ink-muted">{title}</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {skills.map((skill) => (
          <li key={skill} className={`rounded-full px-2.5 py-1 text-role-caption ${className}`}>
            {skill}
          </li>
        ))}
      </ul>
    </div>
  )
}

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
  onApply,
  onSave,
  onDismiss,
}: {
  job: JobItem
  state: RowState
  tailorHref: string | null
  onApply: () => void
  onSave: () => void
  onDismiss: () => void
}) {
  const { text, failed } = useJobDescription(job)
  const view = jobCardView({ ...toCard(job), description: text ?? "" })
  const description = sanitizeJobDescription(text ?? "", job.company)
  const facts = [
    job.workMode ? WORK_MODES[job.workMode] : null,
    job.jobType ? JOB_TYPES[job.jobType] : null,
    job.level ? `${LEVELS[job.level]} level` : null,
    job.visa ? "Mentions visa sponsorship" : null,
  ].filter(Boolean) as string[]

  return (
    <article aria-label={`${job.title} at ${job.company}`} className="p-5">
      <header>
        <div className="flex items-center gap-3">
          <CompanyLogo key={job.id} company={job.company} logoUrl={job.logoUrl} domain={job.companyDomain} size="lg" />
          <p className="text-role-body font-medium text-ink">{job.company}</p>
        </div>
        <Text as="h2" role="heading" className="mt-3">{job.title}</Text>
        <p className="mt-1 text-role-body-small text-ink-muted">
          {[job.location || "Location not given", ageLabel(job.postedAt), `via ${formatJobSource(job.source as never)}`].join(" · ")}
        </p>
        <p className="mt-2 text-role-body text-ink">{payLabel(job.salary) ?? "Pay not stated in the posting"}</p>
        {facts.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {facts.map((fact) => (
              <li key={fact} className="rounded-control border border-hairline px-2 py-1 text-role-caption text-ink">
                {fact}
              </li>
            ))}
          </ul>
        ) : null}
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
          <Button type="button" variant="ghost" className="min-h-11" onClick={onDismiss}>
            Not interested
          </Button>
        </div>
      </header>

      {view.trust && text !== null ? (
        <div className="mt-4">
          <TrustIndicator {...view.trust} />
        </div>
      ) : null}

      {job.matchedSkills.length || job.missingSkills.length ? (
        <section className="mt-6 space-y-3 rounded-card border border-hairline p-4">
          <Text as="h3" role="subheading">How your profile compares</Text>
          <SkillList title="You have" skills={job.matchedSkills} className="bg-positive-wash text-positive" />
          <SkillList title="Asked for, not on your profile" skills={job.missingSkills} className="bg-surface-sunken text-ink" />
          {tailorHref ? (
            <Link href={tailorHref} className="inline-flex min-h-11 items-center text-role-body-small text-accent">
              Tailor your resume
            </Link>
          ) : null}
        </section>
      ) : null}

      <section className="mt-6">
        <Text as="h3" role="subheading">About the job</Text>
        <Text role="body" className="mt-2 whitespace-pre-wrap" aria-busy={text === null && !failed}>
          {failed
            ? "The description could not be loaded. Open the full page to read it."
            : text === null
              ? "Loading the description…"
              : description || "No description is stored for this listing."}
        </Text>
        <Link href={`/jobs/${encodeURIComponent(job.id)}`} className="mt-3 inline-flex min-h-11 items-center text-role-body-small text-accent">
          Open the full page
        </Link>
      </section>
    </article>
  )
}
