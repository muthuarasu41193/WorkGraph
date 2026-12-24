import type { Metadata } from "next"
import { after } from "next/server"
import { cookies } from "next/headers"
import { JobDecision } from "@/components/jobs/JobDecision"
import { getSessionUser } from "@/lib/auth/session-server"
import { fetchLiveJobByPublicId, mapJobRowToCard } from "@/lib/jobs-catalog"
import { MISSING_SKILLS_DETAIL_LIMIT, attachMissingSkills } from "@/lib/job-requirements"
import { tailorHrefForUser } from "@/lib/job-tailor-link"
import { viewerFit } from "@/lib/jobs-search/fit"
import { loadJobItem } from "@/lib/jobs-search/job-item"
import { loadUserProfile } from "@/lib/load-profile"
import { loadJobPreferences } from "@/lib/preferences/store"
import { createServerSupabaseClient } from "@/lib/supabase"
import { EmptyState } from "@/components/states/EmptyState"
import { PageContainer } from "@/components/ui/page-container"
import { PageHeader } from "@/components/ui/page-header"
import { sanitizeJobDescription } from "@/lib/job-summary"

export const dynamic = "force-dynamic"

type Params = { id: string }

async function loadJob(id: string) {
  const supabase = createServerSupabaseClient(await cookies())
  return fetchLiveJobByPublicId(supabase, decodeURIComponent(id))
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params
  const row = await loadJob(id)
  if (!row) return { title: "Job not in the index" }
  const title = row.title || "Job"
  const company = row.company || "Company"
  return {
    title: `${title} at ${company}`,
    description: (sanitizeJobDescription(row.description || "", company) || `${title} at ${company}`).slice(0, 180),
  }
}

function Missing() {
  return (
    <main>
      <PageContainer width="reading" className="py-8">
        <PageHeader title="Job not found" />
        <EmptyState
          title="This role is not in the live index"
          reason="The listing may have been removed by the employer or the source."
          actionLabel="Back to jobs"
          actionHref="/jobs"
        />
      </PageContainer>
    </main>
  )
}

export default async function JobDetailPage({ params }: { params: Promise<Params> }) {
  const { id } = await params
  const row = await loadJob(id)
  if (!row) return <Missing />
  const user = await getSessionUser()
  if (user) {
    const { recordEvent } = await import("@/lib/metrics/record")
    // Counting the view must not hold the page back.
    after(() => recordEvent("match_viewed", user.id))
  }
  const [profile, preferences] = await Promise.all([
    user ? loadUserProfile(user.id) : null,
    user ? loadJobPreferences(user.id) : null,
  ])
  const skills = profile?.skills ?? []
  const supabase = createServerSupabaseClient(await cookies())
  const item = await loadJobItem(supabase, decodeURIComponent(id), { skills, headline: profile?.headline, summary: profile?.summary })
  if (!item) return <Missing />
  const job = attachMissingSkills(
    mapJobRowToCard(row, skills, { skills, headline: profile?.headline, summary: profile?.summary }),
    skills,
    MISSING_SKILLS_DETAIL_LIMIT,
  )
  const tailorHref = await tailorHrefForUser(user?.id ?? null, profile)
  return (
    <main>
      <JobDecision job={job} item={item} viewer={viewerFit(profile, preferences)} userId={user?.id ?? null} tailorHref={tailorHref} />
    </main>
  )
}
