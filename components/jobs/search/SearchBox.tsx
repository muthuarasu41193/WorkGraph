"use client"

import { useEffect, useRef, useState } from "react"
import { MapPin, Search } from "lucide-react"

import { Input } from "@/components/ui/input"
import type { JobFilters } from "@/lib/jobs-search/filters"

const TYPING_PAUSE_MS = 300

function Field({
  icon: Icon,
  label,
  value,
  onSettle,
}: {
  icon: typeof Search
  label: string
  value: string
  onSettle: (value: string, mode: "push" | "replace") => void
}) {
  const [text, setText] = useState(value)
  const [seen, setSeen] = useState(value)
  const timer = useRef<number | null>(null)
  // The timer must call the newest handler, or it would undo a filter changed while typing.
  const settle = useRef(onSettle)
  useEffect(() => {
    settle.current = onSettle
  })
  // The URL changed from outside this box (back button, a removed filter).
  if (seen !== value) {
    setSeen(value)
    if (text.trim() !== value) setText(value)
  }
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current)
  }
  useEffect(() => {
    const stop = () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
    // Going back must not be overwritten by text that was still waiting.
    window.addEventListener("popstate", stop)
    return () => {
      window.removeEventListener("popstate", stop)
      stop()
    }
  }, [])

  return (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <Icon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
      <Input
        className="min-h-12 pl-10"
        value={text}
        placeholder={label}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          cancel()
          timer.current = window.setTimeout(() => settle.current(next.trim(), "replace"), TYPING_PAUSE_MS)
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return
          cancel()
          onSettle(text.trim(), "push")
        }}
      />
    </label>
  )
}

export function SearchBox({
  filters,
  onChange,
}: {
  filters: JobFilters
  onChange: (change: Partial<JobFilters>, mode: "push" | "replace") => void
}) {
  // A comma belongs to the place ("Austin, TX"); a semicolon separates two places.
  const place = filters.places.join("; ")
  return (
    <div className="flex flex-col gap-2 sm:flex-row" role="search">
      <Field
        icon={Search}
        label="Job title, skill or company"
        value={filters.q}
        onSettle={(q, mode) => {
          if (q !== filters.q) onChange({ q }, mode)
        }}
      />
      <Field
        icon={MapPin}
        label="City, state or country"
        value={place}
        onSettle={(text, mode) => {
          if (text !== place) onChange({ places: text.split(";").map((part) => part.trim()).filter(Boolean) }, mode)
        }}
      />
    </div>
  )
}
