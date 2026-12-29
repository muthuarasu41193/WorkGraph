import { jobTags } from "@/lib/jobs-search/tags"
import type { JobItem } from "@/lib/jobs-search/types"
import { cn } from "@/lib/utils"

export function JobTags({ job, className }: { job: JobItem; className?: string }) {
  const tags = jobTags(job)
  if (!tags.length) return null
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {tags.map((tag) => (
        <span key={tag.id} className={cn("rounded-control px-2 py-0.5 text-role-caption", tag.id === "new" ? "bg-accent-wash text-accent" : "bg-surface-sunken text-ink")}>
          {tag.label}
        </span>
      ))}
    </span>
  )
}
