/** One posting as the jobs page shows it, for the full job page. Server side. */
import type { SupabaseClient } from "@supabase/supabase-js"

import type { ProfileMatchInput } from "../job-match"
import { companyKey } from "./filters"
import { toItem, type RpcJob } from "./search"
import type { JobItem } from "./types"

export async function loadJobItem(supabase: SupabaseClient, publicId: string, profile: ProfileMatchInput): Promise<JobItem | null> {
  const id = publicId.trim()
  if (!id) return null
  // Every column, so a database that has not had the newest migration still answers.
  const one = () => supabase.from("jobs").select("*").eq("is_community", false).limit(1)
  let row = ((await one().eq("external_id", id)).data ?? [])[0]
  if (!row && /^\d+$/.test(id)) row = ((await one().eq("id", Number(id))).data ?? [])[0]
  if (!row) return null
  const { data: company } = await supabase.from("companies").select("*").eq("company_key", row.company_key || companyKey(row.company ?? "")).maybeSingle()
  const job = {
    ...row,
    id: row.external_id || String(row.id),
    title: row.title ?? "Role",
    company: row.company ?? "Company",
    location: row.location ?? "",
    description: row.description ?? "",
    countries: row.countries ?? [],
    company_domain: company?.domain ?? row.company_domain ?? null,
    logo_url: company?.logo_url ?? null,
    company_industries: company?.industries ?? [],
  } as RpcJob
  return toItem(job, profile)
}
