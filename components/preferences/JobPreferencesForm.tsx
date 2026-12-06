"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Text } from "@/components/ui/text"
import { formToPreferences, parsePay, preferencesToForm, type PreferenceForm } from "@/lib/preferences/form"
import type { StoredPreferences } from "@/lib/preferences/normalize"
import { PREFERENCE_SELECT_CLASS, PreferenceDetailFields } from "./PreferenceDetailFields"

type Answer = { ok?: boolean; preferences?: StoredPreferences | null; error?: string }
type Notice = { tone: "ok" | "error"; text: string }

const LOAD_FAILED = "Could not load your job preferences."
const SAVE_FAILED = "Could not save your job preferences. Please try again."

export function JobPreferencesForm() {
  const [form, setForm] = useState<PreferenceForm | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/preferences", { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as Answer
        if (!res.ok || !data.ok) setLoadError(data.error ?? LOAD_FAILED)
        else setForm(preferencesToForm(data.preferences ?? null))
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(LOAD_FAILED)
      })
    return () => controller.abort()
  }, [attempt])

  function update(partial: Partial<PreferenceForm>) {
    setNotice(null)
    setForm((current) => (current ? { ...current, ...partial } : current))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!form || saving) return
    if (form.salaryMin.trim() && parsePay(form.salaryMin) === null) {
      setNotice({ tone: "error", text: "Enter minimum pay as a number, or leave it empty." })
      return
    }
    setSaving(true)
    setNotice(null)
    try {
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formToPreferences(form)),
      })
      const data = (await res.json()) as Answer
      if (!res.ok || !data.ok) setNotice({ tone: "error", text: data.error ?? SAVE_FAILED })
      else setNotice({ tone: "ok", text: "Job preferences saved." })
    } catch {
      setNotice({ tone: "error", text: SAVE_FAILED })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-3 rounded-card border border-hairline bg-surface-raised p-4" aria-labelledby="job-preferences-title">
      <Text as="h2" role="subheading" id="job-preferences-title">Job preferences</Text>
      <Text role="body-small" className="text-ink-muted">These filter the job list. They do not change match scores.</Text>
      {loadError ? (
        <div role="alert">
          <Text role="body-small" className="text-danger">{loadError}</Text>
          <Button
            type="button"
            variant="outline"
            className="mt-2 min-h-11"
            onClick={() => {
              setLoadError(null)
              setAttempt((count) => count + 1)
            }}
          >
            Try again
          </Button>
        </div>
      ) : !form ? (
        <Text role="body-small" aria-live="polite">Loading your preferences.</Text>
      ) : (
        <form className="space-y-3" onSubmit={(event) => void save(event)}>
          <label className="block text-role-caption text-ink-muted">
            Target roles, separated by commas
            <Input className="mt-1 min-h-11" value={form.roles} onChange={(event) => update({ roles: event.target.value })} />
          </label>
          <label className="block text-role-caption text-ink-muted">
            Preferred cities or countries, separated by commas
            <Input className="mt-1 min-h-11" value={form.locations} onChange={(event) => update({ locations: event.target.value })} />
          </label>
          <label className="block text-role-caption text-ink-muted">
            Work mode
            <select
              className={PREFERENCE_SELECT_CLASS}
              value={form.locationMode}
              onChange={(event) => update({ locationMode: event.target.value as PreferenceForm["locationMode"] })}
            >
              <option value="any">Any</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </select>
          </label>
          <PreferenceDetailFields value={form} onChange={update} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" className="min-h-11" loading={saving}>Save preferences</Button>
            <Link href="/jobs" className="inline-flex min-h-11 items-center text-role-body-small text-accent">See matching jobs</Link>
          </div>
          <p
            className={`min-h-5 text-role-caption ${notice?.tone === "error" ? "text-danger" : "text-ink-muted"}`}
            role="status"
          >
            {notice?.text}
          </p>
        </form>
      )}
    </section>
  )
}
