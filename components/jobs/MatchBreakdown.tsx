import Link from "next/link"
import { Check, CircleDashed, Minus } from "lucide-react"

import { Text } from "@/components/ui/text"
import { jobFit, type ViewerFit } from "@/lib/jobs-search/fit"
import type { JobItem } from "@/lib/jobs-search/types"
import { cn } from "@/lib/utils"

const STATUS = {
  met: { icon: Check, className: "text-positive", name: "Fits" },
  gap: { icon: Minus, className: "text-caution", name: "Differs" },
  unknown: { icon: CircleDashed, className: "text-ink-subtle", name: "Not known" },
} as const

function SkillList({ title, skills, className }: { title: string; skills: string[]; className: string }) {
  if (!skills.length) return null
  return (
    <div>
      <p className="text-role-caption text-ink-muted">{title}</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {skills.map((skill) => (
          <li key={skill} className={cn("rounded-full px-2.5 py-1 text-role-caption", className)}>{skill}</li>
        ))}
      </ul>
    </div>
  )
}

/** The posting beside the viewer's profile: only comparisons that can be computed from both. */
export function MatchBreakdown({ job, viewer, industries, tailorHref }: { job: JobItem; viewer: ViewerFit | null; industries?: string[]; tailorHref: string | null }) {
  const rows = jobFit(job, viewer, industries)
  const hasSkills = job.matchedSkills.length > 0 || job.missingSkills.length > 0
  if (!rows.length && !hasSkills) return null
  return (
    <section className="space-y-3 rounded-card border border-hairline p-4">
      <div>
        <Text as="h3" role="subheading">How your profile compares</Text>
        <p className="mt-1 text-role-caption text-ink-muted">
          {job.matchPercent === null ? "" : "The percentage is how much your skills and role overlap the posting. "}It is an estimate, not a hiring decision.
        </p>
      </div>
      {rows.length ? (
        <dl className="space-y-2">
          {rows.map((row) => {
            const status = STATUS[row.status]
            return (
              <div key={row.id} className="flex gap-2">
                <status.icon className={cn("mt-0.5 size-4 shrink-0", status.className)} aria-hidden />
                <div className="min-w-0">
                  <dt className="text-role-caption text-ink-muted">{row.label}<span className="sr-only">: {status.name}</span></dt>
                  <dd className="text-role-body-small text-ink">{row.text}</dd>
                </div>
              </div>
            )
          })}
        </dl>
      ) : null}
      <SkillList title="Your skills it names" skills={job.matchedSkills} className="bg-positive-wash text-positive" />
      <SkillList title="It names, not on your profile" skills={job.missingSkills} className="bg-surface-sunken text-ink" />
      {tailorHref && job.missingSkills.length ? (
        <Link href={tailorHref} className="inline-flex min-h-11 items-center text-role-body-small text-accent">Tailor your resume</Link>
      ) : null}
    </section>
  )
}
