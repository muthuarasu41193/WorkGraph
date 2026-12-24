import { CompanyLogo } from "@/components/jobs/CompanyLogo"
import { Text } from "@/components/ui/text"
import { formatJobSource } from "@/lib/job-card-data"
import { ageLabel } from "@/lib/jobs-search/format"
import type { JobItem } from "@/lib/jobs-search/types"

import { JobFacts } from "./JobFacts"
import { JobTags } from "./JobTags"
import { MatchRing } from "./MatchRing"

/** The top of a job, the same in the side panel and on the full page. `children` are the actions. */
export function JobHeader({ job, titleAs = "h2", children }: { job: JobItem; titleAs?: "h1" | "h2"; children?: React.ReactNode }) {
  return (
    <header>
      <div className="flex items-start gap-3">
        <CompanyLogo key={job.id} company={job.company} logoUrl={job.logoUrl} domain={job.companyDomain} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-role-body font-medium text-ink">{job.company}</p>
          <p className="text-role-caption text-ink-muted">{ageLabel(job.postedAt)} · via {formatJobSource(job.source as never)}</p>
        </div>
        {job.matchPercent === null ? null : <MatchRing percent={job.matchPercent} size="lg" />}
      </div>
      <Text as={titleAs} role="heading" className="mt-3">{job.title}</Text>
      <JobTags job={job} className="mt-2" />
      <JobFacts job={job} className="mt-3 rounded-card bg-surface-sunken p-3 sm:grid-cols-3" />
      {job.salary ? null : <p className="mt-2 text-role-caption text-ink-muted">Pay is not stated in the posting.</p>}
      {children}
    </header>
  )
}
