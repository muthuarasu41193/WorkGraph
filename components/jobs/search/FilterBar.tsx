"use client"

import { useState } from "react"
import { ChevronDown, SlidersHorizontal } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { activeChips, EMPTY_FILTERS, type JobFilters } from "@/lib/jobs-search/filters"
import type { JobFacets } from "@/lib/jobs-search/types"
import { cn } from "@/lib/utils"

import {
  CompanySection,
  CountrySection,
  IndustrySection,
  LevelSection,
  ModeSection,
  MoreSection,
  PaySection,
  PostedSection,
  TypeSection,
  YearsSection,
  type SectionProps,
} from "./FilterSections"

export function FilterBar({
  filters,
  facets,
  companyNames,
  signedIn,
  total,
  onChange,
  onReplace,
}: {
  filters: JobFilters
  facets: JobFacets
  companyNames: Record<string, string>
  signedIn: boolean
  total: number
  onChange: (change: Partial<JobFilters>) => void
  onReplace: (next: JobFilters) => void
}) {
  const [drawer, setDrawer] = useState(false)
  const props: SectionProps = { filters, facets, onChange }
  const sections = [
    { id: "posted", label: "Date posted", count: filters.posted ? 1 : 0, body: (group: string) => <PostedSection {...props} group={group} /> },
    { id: "mode", label: "Work mode", count: filters.modes.length, body: () => <ModeSection {...props} /> },
    { id: "country", label: "Country", count: filters.countries.length, body: () => <CountrySection {...props} /> },
    { id: "type", label: "Job type", count: filters.types.length, body: () => <TypeSection {...props} /> },
    { id: "level", label: "Experience", count: filters.levels.length, body: () => <LevelSection {...props} /> },
    { id: "years", label: "Years asked", count: filters.maxYears ? 1 : 0, body: (group: string) => <YearsSection {...props} group={group} /> },
    { id: "pay", label: "Pay", count: Number(filters.payStated) + Number(Boolean(filters.currency)), body: () => <PaySection {...props} /> },
    { id: "company", label: "Company", count: filters.companies.length, body: () => <CompanySection {...props} names={companyNames} /> },
    // Offered once some company has an industry on file.
    ...(filters.industries.length || Object.keys(facets.industry ?? {}).length
      ? [{ id: "industry", label: "Industry", count: filters.industries.length, body: () => <IndustrySection {...props} /> }]
      : []),
    {
      id: "more",
      label: "More",
      count: [filters.direct, filters.visa, filters.hideOld, filters.hideApplied].filter(Boolean).length,
      body: () => <MoreSection {...props} signedIn={signedIn} />,
    },
  ]
  const chips = activeChips(filters, companyNames)
  const pill = "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 pointer-coarse:min-h-11 text-role-body-small"

  return (
    <div className="space-y-2">
      <div className="hidden gap-2 overflow-x-auto p-1 md:flex lg:flex-wrap" role="group" aria-label="Filters">
        {sections.map((section) => (
          <Popover key={section.id}>
            <PopoverTrigger
              className={cn(pill, section.count ? "border-accent bg-accent-wash text-accent" : "border-hairline bg-surface-raised text-ink")}
            >
              {section.label}
              {section.count ? <span className="tabular-nums">· {section.count}</span> : null}
              <ChevronDown className="size-4" aria-hidden />
            </PopoverTrigger>
            <PopoverContent align="start">{section.body(`menu-${section.id}`)}</PopoverContent>
          </Popover>
        ))}
      </div>
      <Button type="button" variant="outline" className="min-h-11 gap-2 md:hidden" onClick={() => setDrawer(true)}>
        <SlidersHorizontal className="size-4" aria-hidden />
        Filters{chips.length ? ` · ${chips.length}` : ""}
      </Button>
      {chips.length ? (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className="wg-touch-target inline-flex min-h-9 items-center gap-1.5 rounded-control bg-surface-sunken px-3 text-role-caption text-ink"
              onClick={() => onReplace(chip.without)}
              aria-label={`Remove filter ${chip.label}`}
            >
              {chip.label}
              <span aria-hidden>×</span>
            </button>
          ))}
          <button type="button" className="wg-touch-target min-h-9 px-2 text-role-caption text-accent" onClick={() => onReplace({ ...EMPTY_FILTERS, sort: filters.sort })}>
            Clear all
          </button>
        </div>
      ) : null}
      <Drawer open={drawer} onOpenChange={setDrawer}>
        <DrawerContent aria-describedby={undefined}>
          <DrawerTitle>Filters</DrawerTitle>
          <div className="mt-3 min-h-0 flex-1 space-y-5 overflow-auto">
            {sections.map((section) => (
              <fieldset key={section.id} className="min-w-0">
                <legend className="text-role-caption text-ink-muted">{section.label}</legend>
                {section.body(`sheet-${section.id}`)}
              </fieldset>
            ))}
          </div>
          <Button type="button" className="mt-3 min-h-11" onClick={() => setDrawer(false)}>
            Show {total.toLocaleString("en-US")} jobs
          </Button>
        </DrawerContent>
      </Drawer>
    </div>
  )
}
