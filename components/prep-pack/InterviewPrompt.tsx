import { PrepForThisLink } from "@/components/prep-pack/PrepForThisLink"
import type { Application } from "@/lib/applications"
import { indiaToday } from "@/lib/applications-followup"
import { interviewRows, shortDate } from "@/lib/prep-pack/interview-prompt"

/** Shown on the tracker while something is at interview stage. More than this is noise. */
const SHOWN = 2

export function InterviewPrompt({ applications }: { applications: Application[] }) {
  const rows = interviewRows(applications, indiaToday())
  if (rows.length === 0) return null
  return (
    <section aria-label="Interview preparation" className="rounded-card border border-accent bg-surface-raised px-4 py-2">
      <ul>
        {rows.slice(0, SHOWN).map(({ application, date }) => (
          <li key={application.id} className="flex flex-wrap items-center gap-x-4">
            <span className="min-w-0 text-role-body-small text-ink [overflow-wrap:anywhere]">
              Interview stage: {application.role} at {application.company}
              {date ? ` · next step ${shortDate(date)}` : ""}
            </span>
            <PrepForThisLink applicationId={application.id} label="Prepare now" />
          </li>
        ))}
      </ul>
      {rows.length > SHOWN ? (
        <p className="text-role-caption text-ink-muted">
          {rows.length - SHOWN} more at interview stage. Use “Prep for this” on their cards.
        </p>
      ) : null}
    </section>
  )
}
