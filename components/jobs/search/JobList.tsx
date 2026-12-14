"use client"

import { Bookmark, X } from "lucide-react"

import { CompanyLogo } from "@/components/jobs/CompanyLogo"
import { isMaybeClosed } from "@/lib/job-staleness"
import { WORK_MODES } from "@/lib/jobs-search/filters"
import { ageLabel, payLabel } from "@/lib/jobs-search/format"
import type { JobItem } from "@/lib/jobs-search/types"
import { cn } from "@/lib/utils"

const SKILLS_SHOWN = 3

export type RowState = { saved: boolean; applied: boolean }

function Row({
  job,
  selected,
  state,
  onOpen,
  onSave,
  onDismiss,
}: {
  job: JobItem
  selected: boolean
  state: RowState
  onOpen: (event: React.MouseEvent) => void
  onSave: () => void
  onDismiss: () => void
}) {
  const pay = payLabel(job.salary)
  const stale = isMaybeClosed(job.postedAt, job.source)
  const notes = [state.saved ? "Saved" : null, state.applied ? "Applied" : null].filter(Boolean).join(" · ")
  return (
    <li className={cn("relative border-b border-hairline", selected ? "lg:bg-accent-wash" : "hover:bg-surface-sunken")}>
      {selected ? <span className="absolute inset-y-0 left-0 hidden w-1 bg-accent lg:block" aria-hidden /> : null}
      <a
        href={`/jobs/${encodeURIComponent(job.id)}`}
        onClick={onOpen}
        aria-current={selected ? "true" : undefined}
        data-job={job.id}
        className="flex gap-3 py-3 pr-24 pl-4"
      >
        <CompanyLogo company={job.company} logoUrl={job.logoUrl} domain={job.companyDomain} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-role-body font-medium text-ink">{job.title}</span>
          <span className="block truncate text-role-body-small text-ink">{job.company}</span>
          <span className="block truncate text-role-body-small text-ink-muted">
            {[job.location, job.workMode ? WORK_MODES[job.workMode] : null].filter(Boolean).join(" · ") || "Location not given"}
          </span>
          {pay || job.years ? (
            <span className="block text-role-body-small text-ink">
              {[pay, job.years ? `${job.years}+ years experience` : null].filter(Boolean).join(" · ")}
            </span>
          ) : null}
          <span className={cn("block text-role-caption", stale ? "text-caution" : "text-ink-subtle")}>
            {ageLabel(job.postedAt)}
            {stale ? " · may be closed" : ""}
            {notes ? ` · ${notes}` : ""}
          </span>
          {job.matchedSkills.length ? (
            <span className="mt-1 block truncate text-role-caption text-positive">
              Your skills: {job.matchedSkills.slice(0, SKILLS_SHOWN).join(", ")}
              {job.matchedSkills.length > SKILLS_SHOWN ? ` +${job.matchedSkills.length - SKILLS_SHOWN}` : ""}
            </span>
          ) : null}
        </span>
      </a>
      <div className="absolute top-2 right-2 flex">
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-control text-ink-muted hover:text-ink"
          onClick={onSave}
          aria-pressed={state.saved}
          aria-label={`${state.saved ? "Remove from saved" : "Save"}: ${job.title}`}
        >
          <Bookmark className={cn("size-4", state.saved && "fill-accent text-accent")} aria-hidden />
        </button>
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-control text-ink-muted hover:text-ink"
          onClick={onDismiss}
          aria-label={`Not interested: ${job.title}`}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </li>
  )
}

export function JobList({
  jobs,
  selectedId,
  justHidden,
  stateOf,
  onOpen,
  onSave,
  onDismiss,
  onUndo,
}: {
  jobs: JobItem[]
  selectedId: string | null
  justHidden: Set<string>
  stateOf: (job: JobItem) => RowState
  onOpen: (job: JobItem, event: React.MouseEvent) => void
  onSave: (job: JobItem) => void
  onDismiss: (job: JobItem) => void
  onUndo: (job: JobItem) => void
}) {
  return (
    <ul>
      {jobs.map((job) =>
        justHidden.has(job.id) ? (
          <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-sunken px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-role-body-small text-ink-muted">Hidden: {job.title}</span>
            <button type="button" className="min-h-11 text-role-body-small text-accent" onClick={() => onUndo(job)}>
              Undo
            </button>
          </li>
        ) : (
          <Row
            key={job.id}
            job={job}
            selected={job.id === selectedId}
            state={stateOf(job)}
            onOpen={(event) => onOpen(job, event)}
            onSave={() => onSave(job)}
            onDismiss={() => onDismiss(job)}
          />
        ),
      )}
    </ul>
  )
}
