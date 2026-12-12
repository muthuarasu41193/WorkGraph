"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { toast } from "@/hooks/use-toast"
import { toQuery, type JobFilters } from "@/lib/jobs-search/filters"
import { readSavedSearches, writeSavedSearches } from "@/lib/saved-searches"

/** Keep this search on the device, or get it by email once a week. */
export function SaveSearch({ filters, signedIn }: { filters: JobFilters; signedIn: boolean }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const query = toQuery({ ...filters, page: 1 })
  const label = name.trim().slice(0, 80)

  function done(title: string) {
    setName("")
    setOpen(false)
    toast({ title, variant: "success" })
  }

  function saveHere() {
    writeSavedSearches([{ id: crypto.randomUUID(), name: label, query }, ...readSavedSearches()])
    done("Search saved on this device")
  }

  async function emailWeekly() {
    setBusy(true)
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: label, query: query.slice(0, 500), frequency: "weekly", discreet: true, min_match: 40 }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) toast({ title: json.error ?? "Could not save the alert", variant: "error" })
      else done("You will get this by email each week")
    } catch {
      toast({ title: "Could not save the alert", variant: "error" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="min-h-11 px-2 text-role-body-small text-accent">Save search</PopoverTrigger>
      <PopoverContent align="end">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (label) saveHere()
          }}
        >
          <label className="block text-role-caption text-ink-muted">
            Name this search
            <Input className="mt-1 min-h-11" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="outline" className="min-h-11" disabled={!label}>
              Save
            </Button>
            {signedIn ? (
              <Button type="button" className="min-h-11" disabled={!label} loading={busy} onClick={() => void emailWeekly()}>
                Email me weekly
              </Button>
            ) : null}
          </div>
          {signedIn ? null : <p className="text-role-caption text-ink-muted">Sign in to get this search by email.</p>}
        </form>
      </PopoverContent>
    </Popover>
  )
}
