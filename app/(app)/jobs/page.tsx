import { redirect } from "next/navigation"

import { JobsSearch } from "@/components/jobs/search/JobsSearch"
import { getSessionUser } from "@/lib/auth/session-server"
import { tailorHrefForUser } from "@/lib/job-tailor-link"
import { viewerFit } from "@/lib/jobs-search/fit"
import { filtersFromPreferences, hasFilters, parseFilters, toQuery } from "@/lib/jobs-search/filters"
import { loadApplications, loadViewer, searchForViewer } from "@/lib/jobs-search/for-viewer"
import { hasActivePreferences } from "@/lib/preferences/normalize"
import { loadJobPreferences } from "@/lib/preferences/store"

export const dynamic = "force-dynamic"

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const raw = await searchParams
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    const item = Array.isArray(value) ? value[0] : value
    if (item) params.set(key, item)
  }
  const filters = parseFilters(params)
  const user = await getSessionUser()
  const [viewer, stored, applications] = await Promise.all([
    loadViewer(user?.id ?? null),
    user ? loadJobPreferences(user.id) : null,
    loadApplications(user?.id ?? null),
  ])
  const hasSkills = Boolean(viewer.profile?.skills.length)

  // A bare visit starts from saved preferences, written into the URL as filters the person can remove.
  const preferred = stored && hasActivePreferences(stored) ? filtersFromPreferences(stored) : null
  if (preferred && hasFilters(preferred) && !hasFilters(filters) && !params.has("prefs") && !params.has("sort")) {
    redirect(`/jobs?${toQuery({ ...preferred, sort: hasSkills ? "match" : "newest" })}&from=prefs`)
  }

  const [result, tailorHref] = await Promise.all([
    searchForViewer(filters, viewer, applications),
    tailorHrefForUser(user?.id ?? null, viewer.profile),
  ])

  return (
    <main>
      <JobsSearch
        initial={{
          query: toQuery(filters),
          result: result.ok ? result : null,
          error: result.ok
            ? null
            : result.reason === "not_ready"
              ? "Job search is being updated. Try again in a few minutes."
              : "Jobs could not be loaded. Try again.",
        }}
        userId={user?.id ?? null}
        applications={applications}
        hasSkills={hasSkills}
        tailorHref={tailorHref}
        preferencesApplied={params.get("from") === "prefs"}
        viewer={viewerFit(viewer.profile, stored)}
      />
    </main>
  )
}
