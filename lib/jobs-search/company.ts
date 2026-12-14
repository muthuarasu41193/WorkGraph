/** What the company tab shows: stored Wikidata facts and the company's other open roles. Server side. */
import type { SupabaseClient } from "@supabase/supabase-js"

import { EMPTY_FILTERS } from "./filters"
import { searchJobs } from "./search"
import type { CompanyInfo } from "./types"

const ROLES_SHOWN = 6

/** Null facts mean the company was not matched, so nothing about it is shown. */
export async function loadCompanyInfo(supabase: SupabaseClient, key: string, excludeId: string): Promise<CompanyInfo> {
  const [company, roles] = await Promise.all([
    // Every column, so a database without the profile columns still answers.
    supabase.from("companies").select("*").eq("company_key", key).maybeSingle(),
    searchJobs(supabase, { ...EMPTY_FILTERS, companies: [key] }, { pageSize: ROLES_SHOWN + 1 }),
  ])
  const row = company.data as Record<string, unknown> | null
  const found = roles.ok ? roles.jobs.filter((job) => job.id !== excludeId) : []
  const others = roles.ok ? roles.total - (roles.jobs.length - found.length) : 0
  return {
    profile: row?.wikidata_id
      ? {
          wikidataId: String(row.wikidata_id),
          website: typeof row.domain === "string" ? row.domain : null,
          founded: (row.founded as number | null) ?? null,
          headquarters: (row.headquarters as string | null) ?? null,
          employees: (row.employees as number | null) ?? null,
          employeesYear: (row.employees_year as number | null) ?? null,
          industries: (row.industries as string[] | null) ?? [],
        }
      : null,
    roles: found.slice(0, ROLES_SHOWN).map((job) => ({ id: job.id, title: job.title, location: job.location, postedAt: job.postedAt })),
    openRoles: others,
  }
}
