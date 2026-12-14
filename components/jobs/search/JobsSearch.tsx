"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { EmptyState } from "@/components/states/EmptyState"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { feedFocusAnnouncement, nextListIndex } from "@/lib/a11y"
import { relaxQuery } from "@/lib/job-feed"
import { activeChips, EMPTY_FILTERS, SORTS, type JobFilters, type Sort, MAX_PAGE } from "@/lib/jobs-search/filters"
import type { ViewerFit } from "@/lib/jobs-search/fit"
import type { AppliedRef } from "@/lib/jobs-search/for-viewer"
import type { JobItem } from "@/lib/jobs-search/types"
import { cn } from "@/lib/utils"

import { FilterBar } from "./FilterBar"
import { HiddenJobs } from "./HiddenJobs"
import { JobList } from "./JobList"
import { JobPane } from "./JobPane"
import { SaveSearch } from "./SaveSearch"
import { SearchBox } from "./SearchBox"
import { useJobActions } from "./useJobActions"
import { useJobSearch, type Found } from "./useJobSearch"

const SIDE_BY_SIDE = "(min-width: 1024px)"
const SHORTCUTS = [
  ["j / k", "Next or previous job"],
  ["Enter", "Open the full page"],
  ["s", "Save"],
  ["x", "Not interested"],
]

const NO_FACETS: Found["facets"] = {
  work_mode: {},
  job_type: {},
  experience: {},
  years: {},
  industry: {},
  country: {},
  currency: {},
  posted: { "1": 0, "7": 0, "30": 0 },
  pay_stated: 0,
  direct: 0,
  visa: 0,
  company: [],
}

type Props = {
  initial: { query: string; result: Found | null; error: string | null }
  userId: string | null
  applications: AppliedRef[]
  hasSkills: boolean
  tailorHref: string | null
  preferencesApplied: boolean
  viewer?: ViewerFit | null
}

function Skeleton() {
  return (
    <ul aria-label="Loading jobs">
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index} className="flex gap-3 border-b border-hairline p-4">
          <span className="size-12 shrink-0 rounded-control bg-surface-sunken" />
          <span className="flex-1 space-y-2">
            <span className="block h-4 w-3/4 rounded-control bg-surface-sunken" />
            <span className="block h-3 w-1/2 rounded-control bg-surface-sunken" />
            <span className="block h-3 w-1/3 rounded-control bg-surface-sunken" />
          </span>
        </li>
      ))}
    </ul>
  )
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))
}

export function JobsSearch({ initial, userId, applications, hasSkills, tailorHref, preferencesApplied, viewer = null }: Props) {
  const router = useRouter()
  const { filters, result, error, loading, selectedId, setFilters, select, retry } = useJobSearch(initial)
  const actions = useJobActions(userId, applications)
  const listRef = useRef<HTMLDivElement>(null)
  const paneRef = useRef<HTMLDivElement>(null)
  const [announcement, setAnnouncement] = useState("")
  const [names, setNames] = useState<Record<string, string>>({})

  const all = result?.jobs ?? []
  const rows = all.filter((job) => !actions.dismissed.has(job.id) || actions.justHidden.has(job.id))
  const hiddenIds = all.filter((job) => !rows.includes(job)).map((job) => job.id)
  const visible = rows.filter((job) => !actions.justHidden.has(job.id))
  const selected = visible.find((job) => job.id === selectedId) ?? visible[0] ?? null
  const total = result?.total ?? 0
  const pages = result ? Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / result.pageSize))) : 1

  // Company chips keep their proper names even after the company drops out of the counts.
  const found = result?.facets.company ?? []
  if (found.some((company) => names[company.key] !== company.name)) {
    setNames({ ...names, ...Object.fromEntries(found.map((company) => [company.key, company.name])) })
  }

  const change = (next: Partial<JobFilters>, mode: "push" | "replace" = "push") => setFilters({ ...filters, ...next, page: 1 }, mode)
  const goToPage = (page: number) => {
    setFilters({ ...filters, page })
    listRef.current?.scrollTo({ top: 0 })
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    paneRef.current?.scrollTo({ top: 0 })
  }, [selected?.id])

  /** The full page uses this for its previous and next buttons. */
  const remember = () => window.sessionStorage.setItem("wg-jobs-ids", JSON.stringify(visible.map((job) => job.id)))

  function open(job: JobItem, event: React.MouseEvent) {
    remember()
    if (event.metaKey || event.ctrlKey || event.shiftKey || !window.matchMedia(SIDE_BY_SIDE).matches) return
    event.preventDefault()
    select(job.id)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey || !selected) return
    if (event.key === "j" || event.key === "k") {
      event.preventDefault()
      const index = nextListIndex(visible.indexOf(selected), event.key === "j" ? 1 : -1, visible.length)
      const job = visible[index]
      select(job.id)
      setAnnouncement(feedFocusAnnouncement(job.title, job.company, index, visible.length))
      listRef.current?.querySelector(`[data-job="${CSS.escape(job.id)}"]`)?.scrollIntoView({ block: "nearest" })
    } else if (event.key === "Enter" && !(event.target instanceof HTMLAnchorElement)) {
      event.preventDefault()
      remember()
      router.push(`/jobs/${encodeURIComponent(selected.id)}`)
    } else if (event.key === "s") {
      actions.save(selected)
    } else if (event.key === "x") {
      actions.dismiss(selected)
    }
  }

  const chips = activeChips(filters, names)
  const relaxed = filters.q ? relaxQuery(filters.q) : null
  const columnHeight = "lg:h-[calc(100vh-17rem)] lg:min-h-96 lg:overflow-auto"

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 p-3 lg:p-4" onKeyDown={onKeyDown}>
      <h1 className="sr-only">Find jobs</h1>
      <SearchBox filters={filters} onChange={change} />
      <FilterBar
        filters={filters}
        facets={result?.facets ?? NO_FACETS}
        companyNames={names}
        signedIn={Boolean(userId)}
        total={total}
        onChange={change}
        onReplace={setFilters}
      />
      {preferencesApplied && chips.length ? (
        <p className="text-role-body-small text-ink-muted">
          Started from your job preferences.{" "}
          <Link href="/profile?view=profile" className="text-accent">Edit preferences</Link>
          {" · "}
          <Link href="/jobs?prefs=off" className="text-accent">Show all jobs</Link>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-1">
        <p className="text-role-body-small text-ink" aria-live="polite">
          {loading ? "Searching…" : result ? `${total.toLocaleString("en-US")} ${total === 1 ? "job" : "jobs"}` : ""}
        </p>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-role-caption text-ink-muted">
            Sort
            <select
              className="min-h-11 rounded-control border border-hairline bg-surface-raised px-2 text-role-body-small text-ink"
              value={filters.sort}
              onChange={(event) => change({ sort: event.target.value as Sort })}
            >
              {(Object.keys(SORTS) as Sort[]).map((sort) => (
                <option key={sort} value={sort} disabled={sort === "match" && !hasSkills}>
                  {sort === "newest" && filters.q ? "Most relevant" : SORTS[sort]}
                  {sort === "match" && !hasSkills ? " (add skills to your profile)" : ""}
                </option>
              ))}
            </select>
          </label>
          <HiddenJobs jobs={actions.hidden} onRestore={actions.showDismissed} />
          <SaveSearch filters={filters} signedIn={Boolean(userId)} />
          <Popover>
            <PopoverTrigger className="hidden min-h-11 items-center px-2 text-role-body-small text-ink-muted lg:inline-flex">Shortcuts</PopoverTrigger>
            <PopoverContent align="end">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-role-body-small">
                {SHORTCUTS.map(([key, what]) => (
                  <div key={key} className="contents">
                    <dt className="font-medium">{key}</dt>
                    <dd className="text-ink-muted">{what}</dd>
                  </div>
                ))}
              </dl>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      {filters.sort === "salary" ? (
        <p className="text-role-caption text-ink-muted">
          Pay is compared as written. {filters.currency ? "" : "Pick a currency under Pay to compare like with like. "}Jobs without pay come last.
        </p>
      ) : null}

      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-card border border-hairline bg-surface-sunken p-3">
          <p className="text-role-body-small">{error}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={retry}>Try again</Button>
        </div>
      ) : null}
      <p className="sr-only" aria-live="polite">{announcement}</p>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div
          ref={listRef}
          className={cn("overflow-hidden rounded-card border border-hairline bg-surface-raised transition-opacity", columnHeight, loading && result && "opacity-60")}
          aria-busy={loading}
        >
          {!result ? (
            error ? null : <Skeleton />
          ) : all.length === 0 ? (
            <div className="space-y-3 p-4">
              <EmptyState
                title="No jobs match"
                reason={chips.length ? "Nothing fits every filter together. Remove one to widen the search." : "No jobs are listed right now."}
                actionLabel={chips.length ? "Clear all filters" : "Reload"}
                onAction={() => (chips.length ? setFilters(EMPTY_FILTERS) : retry())}
              />
              {relaxed ? (
                <button type="button" className="min-h-11 text-role-body-small text-accent" onClick={() => change({ q: relaxed })}>
                  Search for “{relaxed}” instead
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <JobList
                jobs={rows}
                selectedId={selected?.id ?? null}
                justHidden={actions.justHidden}
                stateOf={actions.stateOf}
                onOpen={open}
                onSave={actions.save}
                onDismiss={actions.dismiss}
                onUndo={actions.undo}
              />
              {hiddenIds.length ? (
                <p className="p-4 text-role-caption text-ink-muted">
                  {hiddenIds.length} on this page hidden as not interested.{" "}
                  <button type="button" className="min-h-11 text-accent" onClick={() => actions.showDismissed(hiddenIds)}>Show</button>
                </p>
              ) : null}
              {pages > 1 ? (
                <nav className="flex items-center justify-between gap-2 p-3" aria-label="Result pages">
                  <Button type="button" variant="outline" className="min-h-11" disabled={filters.page <= 1} onClick={() => goToPage(filters.page - 1)}>Previous</Button>
                  <span className="text-role-caption text-ink-muted">Page {filters.page.toLocaleString("en-US")} of {pages.toLocaleString("en-US")}</span>
                  <Button type="button" variant="outline" className="min-h-11" disabled={filters.page >= pages} onClick={() => goToPage(filters.page + 1)}>Next</Button>
                </nav>
              ) : null}
            </>
          )}
        </div>
        <div ref={paneRef} className={cn("hidden rounded-card border border-hairline bg-surface-raised lg:block", columnHeight)}>
          {selected ? (
            <JobPane
              job={selected}
              state={actions.stateOf(selected)}
              tailorHref={tailorHref}
              userId={userId}
              viewer={viewer}
              onApply={() => actions.apply(selected)}
              onSave={() => actions.save(selected)}
              onDismiss={() => actions.dismiss(selected)}
            />
          ) : null}
        </div>
      </div>

      {actions.trackJob ? (
        <div role="status" className="fixed right-3 bottom-24 left-3 z-toast flex flex-wrap items-center gap-2 rounded-card border border-hairline bg-surface-raised p-3 shadow-overlay md:left-auto md:max-w-md">
          <p className="text-role-body-small">Did you apply to {actions.trackJob.title} at {actions.trackJob.company}?</p>
          <Button type="button" className="min-h-11" onClick={() => void actions.addToTracker(actions.trackJob!)}>Add to tracker</Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={actions.closeTrack}>Not now</Button>
        </div>
      ) : null}
    </div>
  )
}
