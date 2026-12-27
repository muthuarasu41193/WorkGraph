"use client"

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import Link from "next/link"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { DismissedJob } from "@/lib/dismissed-jobs"

/** Jobs marked "Not interested" on this device, newest first, each one can be brought back. */
export function HiddenJobs({ jobs, onRestore }: { jobs: DismissedJob[]; onRestore: (ids: string[]) => void }) {
  if (!jobs.length) return null
  return (
    <Popover>
      <PopoverTrigger className="inline-flex min-h-11 items-center px-2 text-role-body-small text-ink-muted">
        Hidden · {jobs.length.toLocaleString("en-US")}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex items-center justify-between gap-2">
          <p className="text-role-body-small font-medium text-ink">Not interested</p>
          <button type="button" className="min-h-11 text-role-caption text-accent" onClick={() => onRestore(jobs.map((job) => job.id))}>
            Show all again
          </button>
        </div>
        <p className="text-role-caption text-ink-muted">Kept on this device only.</p>
        <ul className="mt-2 max-h-72 overflow-auto">
          {[...jobs].reverse().map((job) => (
            <li key={job.id} className="flex items-center gap-2 border-t border-hairline py-1">
              {job.company ? <CompanyLogo company={job.company} size="sm" /> : null}
              <Link href={`/jobs/${encodeURIComponent(job.id)}`} className="min-w-0 flex-1 py-2">
                <span className="block truncate text-role-body-small text-ink">{job.title ?? "Job hidden earlier"}</span>
                {job.company ? <span className="block truncate text-role-caption text-ink-muted">{job.company}</span> : null}
              </Link>
              <button type="button" className="min-h-11 shrink-0 px-2 text-role-caption text-accent" onClick={() => onRestore([job.id])} aria-label={`Show again: ${job.title ?? job.id}`}>
                Show
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
