"use client"

/** Save, dismiss, apply and track — what a person does with one job. */
import { useMemo, useState, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"

import { toast } from "@/hooks/use-toast"
import { dismissedSnapshot, readDismissedJobs, subscribeDismissedJobs, writeDismissedJobs } from "@/lib/dismissed-jobs"
import type { AppliedRef } from "@/lib/jobs-search/for-viewer"
import type { JobItem } from "@/lib/jobs-search/types"
import { toggleSavedJobId } from "@/lib/saved-jobs-storage"

function subscribeSaved(onStoreChange: () => void) {
  window.addEventListener("wg-saved-jobs", onStoreChange)
  window.addEventListener("storage", onStoreChange)
  return () => {
    window.removeEventListener("wg-saved-jobs", onStoreChange)
    window.removeEventListener("storage", onStoreChange)
  }
}

function ids(raw: string, pick: (item: unknown) => unknown): Set<string> {
  try {
    const parsed = JSON.parse(raw || "[]") as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.map(pick).filter((id): id is string => typeof id === "string"))
  } catch {
    return new Set()
  }
}

export function useJobActions(userId: string | null, applications: AppliedRef[]) {
  const router = useRouter()
  const savedRaw = useSyncExternalStore(
    subscribeSaved,
    () => (userId ? window.localStorage.getItem(`wg-saved-catalog-jobs:${userId}`) ?? "" : ""),
    () => "",
  )
  const dismissedRaw = useSyncExternalStore(subscribeDismissedJobs, dismissedSnapshot, () => "")
  const saved = useMemo(() => ids(savedRaw, (item) => item), [savedRaw])
  const dismissed = useMemo(() => ids(dismissedRaw, (item) => (item as { id?: unknown })?.id), [dismissedRaw])
  const [justHidden, setJustHidden] = useState<Set<string>>(new Set())
  const [tracked, setTracked] = useState<string[]>([])
  const [trackJob, setTrackJob] = useState<JobItem | null>(null)

  const isApplied = (job: JobItem) =>
    tracked.includes(job.id) ||
    applications.some(
      (row) =>
        (job.applyUrl && row.job_url === job.applyUrl) ||
        (row.company.trim().toLowerCase() === job.company.trim().toLowerCase() &&
          row.role.trim().toLowerCase() === job.title.trim().toLowerCase()),
    )

  const signIn = (id: string) => router.push(`/login?next=${encodeURIComponent(`/jobs/${encodeURIComponent(id)}`)}`)

  return {
    dismissed,
    justHidden,
    trackJob,
    stateOf: (job: JobItem) => ({ saved: saved.has(job.id), applied: isApplied(job) }),
    save(job: JobItem) {
      if (!userId) return signIn(job.id)
      toggleSavedJobId(userId, job.id)
      window.dispatchEvent(new Event("wg-saved-jobs"))
    },
    dismiss(job: JobItem) {
      setJustHidden((current) => new Set([...current, job.id]))
      writeDismissedJobs([...readDismissedJobs().filter((item) => item.id !== job.id), { id: job.id }])
    },
    undo(job: JobItem) {
      setJustHidden((current) => new Set([...current].filter((id) => id !== job.id)))
      writeDismissedJobs(readDismissedJobs().filter((item) => item.id !== job.id))
    },
    showDismissed(jobIds: string[]) {
      writeDismissedJobs(readDismissedJobs().filter((item) => !jobIds.includes(item.id)))
    },
    apply(job: JobItem) {
      window.open(job.applyUrl, "_blank", "noopener,noreferrer")
      setTrackJob(job)
    },
    closeTrack: () => setTrackJob(null),
    async addToTracker(job: JobItem) {
      if (!userId) return signIn(job.id)
      const res = await fetch("/api/applications", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: job.company, role: job.title, job_url: job.applyUrl || null, status: "applied" }),
      }).catch(() => null)
      if (!res?.ok) {
        toast({ title: "Could not add this to your tracker", variant: "error" })
        return
      }
      setTracked((current) => [...current, job.id])
      setTrackJob(null)
      toast({ title: "Added to your tracker", variant: "success" })
    },
  }
}
