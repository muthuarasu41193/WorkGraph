"use client"

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { useEffect, useState } from "react"
import Link from "next/link"

import { Text } from "@/components/ui/text"
import { ageLabel } from "@/lib/jobs-search/format"
import type { CompanyInfo, CompanyProfile, JobItem } from "@/lib/jobs-search/types"

function Facts({ profile }: { profile: CompanyProfile }) {
  const facts: [string, React.ReactNode][] = [
    ["Founded", profile.founded],
    ["Headquarters", profile.headquarters],
    [
      "Size",
      profile.employees ? `${profile.employees.toLocaleString("en-US")} employees${profile.employeesYear ? ` (${profile.employeesYear})` : ""}` : null,
    ],
    [
      "Website",
      profile.website ? (
        <a href={`https://${profile.website}`} target="_blank" rel="noopener noreferrer" className="text-accent">{profile.website}</a>
      ) : null,
    ],
    ["Industry", profile.industries.join(", ") || null],
  ]
  return (
    <div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-role-body-small">
        {facts.map(([name, value]) =>
          value ? (
            <div key={name} className="contents">
              <dt className="text-ink-muted">{name}</dt>
              <dd className="min-w-0 break-words text-ink">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <p className="mt-2 text-role-caption text-ink-subtle">
        From{" "}
        <a href={`https://www.wikidata.org/wiki/${encodeURIComponent(profile.wikidataId)}`} target="_blank" rel="noopener noreferrer" className="text-accent">
          Wikidata
        </a>
        , matched on the company&apos;s website. Figures may be out of date.
      </p>
    </div>
  )
}

/** The company tab. Loaded only when somebody opens it. Give it a key per job. */
export function CompanyPanel({ job }: { job: JobItem }) {
  const [info, setInfo] = useState<CompanyInfo | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await fetch(`/api/jobs/company?${new URLSearchParams({ key: job.companyKey, job: job.id })}`, { signal: controller.signal })
        const data = (await res.json()) as CompanyInfo & { ok?: boolean }
        if (!res.ok || !data.ok) throw new Error("not loaded")
        setInfo(data)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    })()
    return () => controller.abort()
  }, [job.companyKey, job.id])

  if (failed) return <Text role="body-small">The company details could not be loaded.</Text>
  if (!info) return <Text role="body-small" aria-busy>Loading…</Text>
  return (
    <div className="space-y-6">
      {info.profile ? <Facts profile={info.profile} /> : null}
      <section>
        <div className="flex items-center gap-2">
          <CompanyLogo company={job.company} size="sm" />
          <Text as="h3" role="subheading">Other open roles at {job.company}</Text>
        </div>
        {info.roles.length ? (
          <ul className="mt-2">
            {info.roles.map((role) => (
              <li key={role.id} className="border-t border-hairline">
                <Link href={`/jobs/${encodeURIComponent(role.id)}`} className="block py-2">
                  <span className="block text-role-body-small text-ink">{role.title}</span>
                  <span className="block text-role-caption text-ink-muted">{[role.location || "Location not given", ageLabel(role.postedAt)].join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Text role="body-small" className="mt-2">No other role from this company is listed right now.</Text>
        )}
        {info.openRoles > info.roles.length ? (
          <Link href={`/jobs?company=${encodeURIComponent(job.companyKey)}&prefs=off`} className="mt-1 inline-flex min-h-11 items-center text-role-body-small text-accent">
            See all {info.openRoles.toLocaleString("en-US")}
          </Link>
        ) : null}
      </section>
    </div>
  )
}
