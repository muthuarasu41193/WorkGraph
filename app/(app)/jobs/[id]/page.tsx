import type { Metadata } from "next"
import { after } from "next/server"
import { cookies } from "next/headers"
import { JobDecision } from "@/components/jobs/JobDecision"
import { getSessionUser } from "@/lib/auth/session-server"
import { fetchLiveJobByPublicId, mapJobRowToCard } from "@/lib/jobs-catalog"
import { MISSING_SKILLS_DETAIL_LIMIT, attachMissingSkills } from "@/lib/job-requirements"
import { tailorHrefForUser } from "@/lib/job-tailor-link"
import { companyKey } from "@/lib/jobs-search/filters"
import { loadUserProfile } from "@/lib/load-profile"
import { createServerSupabaseClient } from "@/lib/supabase"
import { Text } from "@/components/ui/text"
import { sanitizeJobDescription } from "@/lib/job-summary"
import Link from "next/link"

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

/** Absent logos are normal, so a failed lookup shows initials. */
async function loadLogo(company: string) {
  const supabase = createServerSupabaseClient(await cookies())
  const { data } = await supabase.from("companies").select("logo_url, domain").eq("company_key", companyKey(company)).maybeSingle()
  return data as { logo_url: string | null; domain: string | null } | null
}

export default async function JobDetailPage({ params }: { params: Promise<Params> }) {
  const { id } = await params
  const row = await loadJob(id)
  if (!row) {
    return (
      <main className="measure p-4">
        <Text as="h2" role="heading">This role is not in the live index.</Text>
        <Link href="/jobs" className="mt-3 inline-flex min-h-11 items-center text-accent">Back to jobs</Link>
      </main>
    )
  }
  const user = await getSessionUser()
  if (user) {
    const { recordEvent } = await import("@/lib/metrics/record")
    // Counting the view must not hold the page back.
    after(() => recordEvent("match_viewed", user.id))
  }
  const [profile, logo] = await Promise.all([user ? loadUserProfile(user.id) : null, loadLogo(row.company || "")])
  const skills = profile?.skills ?? []
  const job = attachMissingSkills(
    mapJobRowToCard(row, skills, { skills, headline: profile?.headline, summary: profile?.summary }),
    skills,
    MISSING_SKILLS_DETAIL_LIMIT,
  )
  const tailorHref = await tailorHrefForUser(user?.id ?? null, profile)
  return (
    <main>
      <JobDecision job={job} logo={logo} userId={user?.id ?? null} tailorHref={tailorHref} />
    </main>
  )
}
