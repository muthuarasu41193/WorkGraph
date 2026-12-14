import { BarChart3, Banknote, Briefcase, Clock, Laptop, MapPin } from "lucide-react"

import { JOB_TYPES, LEVELS, WORK_MODES } from "@/lib/jobs-search/filters"
import { payLabel } from "@/lib/jobs-search/format"
import type { JobItem } from "@/lib/jobs-search/types"
import { cn } from "@/lib/utils"

/** Location, work mode, type, level, pay and years in one small grid. Only what the posting gives is listed. */
export function JobFacts({ job, className }: { job: JobItem; className?: string }) {
  const facts = [
    { id: "location", icon: MapPin, name: "Location", value: job.location || "Location not given" },
    // "Remote" as both location and work mode is said once.
    { id: "mode", icon: Laptop, name: "Work mode", value: job.workMode && job.location.toLowerCase() !== WORK_MODES[job.workMode].toLowerCase() ? WORK_MODES[job.workMode] : null },
    { id: "type", icon: Briefcase, name: "Job type", value: job.jobType ? JOB_TYPES[job.jobType] : null },
    { id: "level", icon: BarChart3, name: "Level", value: job.level ? `${LEVELS[job.level]} level` : null },
    { id: "pay", icon: Banknote, name: "Pay", value: payLabel(job.salary) },
    { id: "years", icon: Clock, name: "Experience", value: job.years ? `${job.years}+ years experience` : null },
  ]
  return (
    <span className={cn("grid grid-cols-2 gap-x-3 gap-y-1", className)}>
      {facts.map((fact) =>
        fact.value ? (
          <span key={fact.id} className="flex min-w-0 items-start gap-1.5 text-role-caption text-ink">
            <fact.icon className="mt-0.5 size-3.5 shrink-0 text-ink-subtle" aria-hidden />
            <span className="sr-only">{fact.name}: </span>
            <span className="min-w-0 break-words">{fact.value}</span>
          </span>
        ) : null,
      )}
    </span>
  )
}
