import Link from "next/link"

import { AskJob } from "@/components/jobs/AskJob"
import { JobTailoringPanel } from "@/components/jobs/JobTailoringPanel"

/** The AI tools for one job. Each runs only when the person asks for it. Give it a key per job. */
export function JobAiTools({ jobId, userId }: { jobId: string; userId: string | null }) {
  const letter = `/profile?view=cover-letters&job=${encodeURIComponent(jobId)}`
  return (
    <div className="space-y-6">
      <AskJob jobId={jobId} signedIn={Boolean(userId)} />
      <div>
        <JobTailoringPanel jobId={jobId} userId={userId} />
        <Link href={userId ? letter : `/login?next=${encodeURIComponent(letter)}`} className="mt-2 inline-flex min-h-11 items-center text-role-body-small text-accent">
          Write a cover letter for this job
        </Link>
      </div>
    </div>
  )
}
