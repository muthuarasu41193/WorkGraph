"use client"

import { useState } from "react"

import { CompanyLogo } from "@/components/jobs/CompanyLogo"
import { Input } from "@/components/ui/input"
import {
  companyKey,
  countryName,
  CURRENCIES,
  JOB_TYPES,
  LEVELS,
  POSTED_WINDOWS,
  WORK_MODES,
  YEARS_OPTIONS,
  yearsLabel,
  type JobFilters,
} from "@/lib/jobs-search/filters"
import type { JobFacets } from "@/lib/jobs-search/types"

export type SectionProps = {
  filters: JobFilters
  facets: JobFacets
  onChange: (change: Partial<JobFilters>) => void
}

const toggle = <T,>(values: T[], value: T): T[] => (values.includes(value) ? values.filter((item) => item !== value) : [...values, value])

function Option({
  type = "checkbox",
  name,
  checked,
  label,
  count,
  onChange,
  children,
}: {
  type?: "checkbox" | "radio"
  name?: string
  checked: boolean
  label: string
  count?: number
  onChange: () => void
  children?: React.ReactNode
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-role-body-small">
      <input type={type} name={name} className="size-4 shrink-0 accent-accent" checked={checked} onChange={onChange} />
      {children}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count === undefined ? null : <span className="text-role-caption text-ink-subtle tabular-nums">{count.toLocaleString("en-US")}</span>}
    </label>
  )
}

export function PostedSection({ filters, facets, onChange, group }: SectionProps & { group: string }) {
  return (
    <div>
      <Option type="radio" name={group} label="Any time" checked={filters.posted === null} onChange={() => onChange({ posted: null })} />
      {(Object.keys(POSTED_WINDOWS) as (keyof typeof POSTED_WINDOWS)[]).map((days) => (
        <Option
          key={days}
          type="radio"
          name={group}
          label={POSTED_WINDOWS[days]}
          count={facets.posted[days]}
          checked={filters.posted === Number(days)}
          onChange={() => onChange({ posted: Number(days) as JobFilters["posted"] })}
        />
      ))}
    </div>
  )
}

function CheckList<K extends string>({
  labels,
  counts,
  selected,
  onToggle,
}: {
  labels: Record<K, string>
  counts: Record<string, number>
  selected: K[]
  onToggle: (key: K) => void
}) {
  return (
    <div>
      {(Object.keys(labels) as K[]).map((key) => (
        <Option key={key} label={labels[key]} count={counts[key] ?? 0} checked={selected.includes(key)} onChange={() => onToggle(key)} />
      ))}
    </div>
  )
}

export function ModeSection({ filters, facets, onChange }: SectionProps) {
  return <CheckList labels={WORK_MODES} counts={facets.work_mode} selected={filters.modes} onToggle={(key) => onChange({ modes: toggle(filters.modes, key) })} />
}

export function TypeSection({ filters, facets, onChange }: SectionProps) {
  return <CheckList labels={JOB_TYPES} counts={facets.job_type} selected={filters.types} onToggle={(key) => onChange({ types: toggle(filters.types, key) })} />
}

export function LevelSection({ filters, facets, onChange }: SectionProps) {
  return (
    <div>
      <CheckList labels={LEVELS} counts={facets.experience} selected={filters.levels} onToggle={(key) => onChange({ levels: toggle(filters.levels, key) })} />
      <p className="mt-1 text-role-caption text-ink-muted">Read from the title and stated years. Jobs that give neither are left out when you pick a level.</p>
    </div>
  )
}

export function YearsSection({ filters, facets, onChange, group }: SectionProps & { group: string }) {
  return (
    <div>
      <Option type="radio" name={group} label="Any number" checked={filters.maxYears === null} onChange={() => onChange({ maxYears: null })} />
      {YEARS_OPTIONS.map((years) => (
        <Option
          key={years}
          type="radio"
          name={group}
          label={yearsLabel(years)}
          count={facets.years?.[String(years)]}
          checked={filters.maxYears === years}
          onChange={() => onChange({ maxYears: years })}
        />
      ))}
      <p className="mt-1 text-role-caption text-ink-muted">Only jobs that state a number are listed when you pick one.</p>
    </div>
  )
}

export function IndustrySection({ filters, facets, onChange }: SectionProps) {
  const counts = facets.industry ?? {}
  const names = [...new Set([...filters.industries, ...Object.keys(counts)])]
  names.sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || a.localeCompare(b))
  return (
    <div>
      <div className="max-h-64 overflow-auto">
        {names.map((name) => (
          <Option key={name} label={name} count={counts[name] ?? 0} checked={filters.industries.includes(name)} onChange={() => onChange({ industries: toggle(filters.industries, name) })} />
        ))}
      </div>
      <p className="mt-1 text-role-caption text-ink-muted">From Wikidata. Companies it does not list are left out when you pick one.</p>
    </div>
  )
}

export function CountrySection({ filters, facets, onChange }: SectionProps) {
  const codes: string[] = [...new Set([...filters.countries, ...Object.keys(facets.country)])]
  codes.sort((a, b) => (facets.country[b] ?? 0) - (facets.country[a] ?? 0))
  return (
    <div className="max-h-64 overflow-auto">
      {codes.length === 0 ? <p className="text-role-body-small text-ink-muted">No country is recorded for these jobs.</p> : null}
      {codes.map((code) => (
        <Option
          key={code}
          label={countryName(code)}
          count={facets.country[code] ?? 0}
          checked={filters.countries.includes(code)}
          onChange={() => onChange({ countries: toggle(filters.countries, code) })}
        />
      ))}
    </div>
  )
}

export function PaySection({ filters, facets, onChange }: SectionProps) {
  const [min, setMin] = useState(filters.salaryMin ? String(filters.salaryMin) : "")
  const apply = () => {
    const value = Number(min.replace(/[^\d]/g, ""))
    const salaryMin = value > 0 && filters.currency ? value : null
    if (salaryMin !== filters.salaryMin) onChange({ salaryMin })
  }
  return (
    <div className="space-y-3">
      <Option label="Only jobs that state pay" count={facets.pay_stated} checked={filters.payStated} onChange={() => onChange({ payStated: !filters.payStated })} />
      <label className="block text-role-caption text-ink-muted">
        Currency
        <select
          className="mt-1 block min-h-11 w-full rounded-control border border-hairline bg-surface-raised px-2 text-role-body-small text-ink"
          value={filters.currency ?? ""}
          onChange={(event) => {
            const currency = (event.target.value || null) as JobFilters["currency"]
            setMin("")
            onChange({ currency, salaryMin: null })
          }}
        >
          <option value="">Any currency</option>
          {CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {code} ({(facets.currency[code] ?? 0).toLocaleString("en-US")})
            </option>
          ))}
        </select>
      </label>
      <label className="block text-role-caption text-ink-muted">
        Minimum a year
        <Input
          className="mt-1 min-h-11"
          inputMode="numeric"
          value={min}
          disabled={!filters.currency}
          placeholder={filters.currency ? "e.g. 1500000" : "Choose a currency first"}
          onChange={(event) => setMin(event.target.value)}
          onBlur={apply}
          onKeyDown={(event) => {
            if (event.key === "Enter") apply()
          }}
        />
      </label>
    </div>
  )
}

export function CompanySection({ filters, facets, onChange, names }: SectionProps & { names: Record<string, string> }) {
  const [find, setFind] = useState("")
  const key = companyKey(find)
  const listed = facets.company.filter((item) => !key || item.key.includes(key))
  const unlisted = filters.companies.filter((item) => !facets.company.some((company) => company.key === item))
  return (
    <div>
      <Input className="min-h-11" aria-label="Find a company" placeholder="Find a company" value={find} onChange={(event) => setFind(event.target.value)} />
      <div className="mt-2 max-h-64 overflow-auto">
        {unlisted.map((item) => (
          <Option key={item} label={names[item] ?? item} checked onChange={() => onChange({ companies: toggle(filters.companies, item) })} />
        ))}
        {listed.map((company) => (
          <Option
            key={company.key}
            label={company.name}
            count={company.count}
            checked={filters.companies.includes(company.key)}
            onChange={() => onChange({ companies: toggle(filters.companies, company.key) })}
          >
            <CompanyLogo company={company.name} logoUrl={company.logo_url} domain={company.domain} />
          </Option>
        ))}
        {key && listed.length === 0 ? (
          <button type="button" className="min-h-11 text-left text-role-body-small text-accent" onClick={() => onChange({ companies: toggle(filters.companies, key) })}>
            Look for a company called “{find.trim()}”
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function MoreSection({ filters, facets, onChange, signedIn }: SectionProps & { signedIn: boolean }) {
  return (
    <div>
      <Option label="Direct from the employer" count={facets.direct} checked={filters.direct} onChange={() => onChange({ direct: !filters.direct })} />
      <Option label="Mentions visa sponsorship" count={facets.visa} checked={filters.visa} onChange={() => onChange({ visa: !filters.visa })} />
      <Option label="Hide posts over 30 days old" checked={filters.hideOld} onChange={() => onChange({ hideOld: !filters.hideOld })} />
      {signedIn ? (
        <Option label="Hide jobs you applied to" checked={filters.hideApplied} onChange={() => onChange({ hideApplied: !filters.hideApplied })} />
      ) : null}
    </div>
  )
}
