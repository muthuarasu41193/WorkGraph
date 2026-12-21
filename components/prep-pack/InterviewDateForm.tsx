"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/hooks/use-toast"

type Props = {
  /** Set for a tracker row: the date is saved on it. */
  applicationId: string | null
  jobId: string | null
  date: string
  min: string
  max: string
  /** True when the row's next step is empty or the automatic follow-up, so it can be renamed. */
  renameStep: boolean
}

export function InterviewDateForm({ applicationId, jobId, date, min, max, renameStep }: Props) {
  const router = useRouter()
  const [value, setValue] = useState(date)
  const [saving, setSaving] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!value) return
    const query = new URLSearchParams(applicationId ? { application: applicationId } : { job: jobId ?? "" })
    query.set("date", value)

    if (applicationId) {
      setSaving(true)
      try {
        const response = await fetch(`/api/applications/${applicationId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ next_step_date: value, ...(renameStep ? { next_step: "Interview" } : {}) }),
        })
        if (!response.ok) throw new Error("save failed")
      } catch {
        toast({ title: "The date was not saved to your tracker", variant: "error" })
      } finally {
        setSaving(false)
      }
    }
    router.push(`/prep-pack/countdown?${query.toString()}`)
  }

  return (
    // Without JavaScript the form still reloads the plan for the chosen date.
    <form action="/prep-pack/countdown" method="get" onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name={applicationId ? "application" : "job"} value={applicationId ?? jobId ?? ""} />
      <label className="flex flex-col gap-1 text-role-caption text-fg-secondary">
        Interview date
        <Input
          type="date"
          name="date"
          required
          min={min}
          max={max}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="min-h-11"
        />
      </label>
      <Button type="submit" variant="secondary" className="min-h-11" disabled={saving} aria-busy={saving}>
        {saving ? "Saving…" : applicationId ? "Save date and replan" : "Replan"}
      </Button>
    </form>
  )
}
