"use client"

/** The filters live in the URL, so back, reload and shared links all show the same search. */
import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"

import { parseFilters, toQuery, type JobFilters } from "@/lib/jobs-search/filters"
import type { SearchResult } from "@/lib/jobs-search/types"

export type Found = Extract<SearchResult, { ok: true }>

const CACHE_LIMIT = 30

function writeUrl(params: URLSearchParams, mode: "push" | "replace") {
  const qs = params.toString()
  const url = qs ? `/jobs?${qs}` : "/jobs"
  if (mode === "push") window.history.pushState(null, "", url)
  else window.history.replaceState(null, "", url)
}

export function useJobSearch(initial: { query: string; result: Found | null; error: string | null }) {
  const searchParams = useSearchParams()
  const filters = parseFilters(new URLSearchParams(searchParams.toString()))
  const query = toQuery(filters)
  const cache = useRef(new Map<string, Found>(initial.result ? [[initial.query, initial.result]] : []))
  const [shown, setShown] = useState({ query: initial.query, result: initial.result, error: initial.error })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const cached = cache.current.get(query)
    if (cached) {
      setShown({ query, result: cached, error: null })
      return
    }
    if (query === initial.query && initial.error && attempt === 0) {
      setShown({ query, result: null, error: initial.error })
      return
    }
    const controller = new AbortController()
    const fail = (message: string) => setShown((current) => ({ query, result: current.result, error: message }))
    void (async () => {
      try {
        const res = await fetch(`/api/jobs/search?${query}`, { signal: controller.signal })
        const data = (await res.json()) as Found | { ok: false; error?: string }
        if (!data.ok) {
          fail(data.error ?? "Jobs could not be loaded. Try again.")
          return
        }
        if (cache.current.size >= CACHE_LIMIT) cache.current.delete(cache.current.keys().next().value as string)
        cache.current.set(query, data)
        setShown({ query, result: data, error: null })
      } catch {
        if (!controller.signal.aborted) fail("Jobs could not be loaded. Check your connection and try again.")
      }
    })()
    return () => controller.abort()
  }, [query, attempt, initial.query, initial.error])

  /** Writes new filters to the URL. Callers reset the page when a filter changes. */
  const setFilters = useCallback((next: JobFilters, mode: "push" | "replace" = "push") => {
    const params = new URLSearchParams(toQuery(next))
    if (new URLSearchParams(window.location.search).get("prefs") === "off" || toQuery(next) === "") params.set("prefs", "off")
    writeUrl(params, mode)
  }, [])

  const select = useCallback((id: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set("job", id)
    writeUrl(params, "replace")
  }, [])

  return {
    filters,
    result: shown.result,
    error: shown.query === query ? shown.error : null,
    loading: shown.query !== query,
    selectedId: searchParams.get("job"),
    setFilters,
    select,
    retry: () => {
      cache.current.delete(query)
      setShown((current) => ({ ...current, query: "\u0000", error: null }))
      setAttempt((value) => value + 1)
    },
  }
}
