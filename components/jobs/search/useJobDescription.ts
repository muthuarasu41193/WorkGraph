"use client"

import { useEffect, useState } from "react"

import type { JobItem } from "@/lib/jobs-search/types"

const CACHE_LIMIT = 100
const cache = new Map<string, string>()

/** The description of the open job: already on the card, or asked for once. Null while on its way. */
export function useJobDescription(job: JobItem): { text: string | null; failed: boolean } {
  const [loaded, setLoaded] = useState<{ id: string; text: string | null }>({ id: "", text: null })
  const known = job.description ?? cache.get(job.id) ?? null

  useEffect(() => {
    if (known !== null) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await fetch(`/api/jobs/description?id=${encodeURIComponent(job.id)}`, { signal: controller.signal })
        const data = (await res.json()) as { ok?: boolean; description?: string }
        if (!res.ok || !data.ok) throw new Error("not loaded")
        const text = data.description ?? ""
        if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
        cache.set(job.id, text)
        setLoaded({ id: job.id, text })
      } catch {
        if (!controller.signal.aborted) setLoaded({ id: job.id, text: null })
      }
    })()
    return () => controller.abort()
  }, [job.id, known])

  if (known !== null) return { text: known, failed: false }
  const mine = loaded.id === job.id
  return { text: mine ? loaded.text : null, failed: mine && loaded.text === null }
}
