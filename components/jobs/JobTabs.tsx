"use client"

import { useState } from "react"

import { cn } from "@/lib/utils"

import type { JobItem } from "@/lib/jobs-search/types"
import { CompanyPanel } from "./CompanyPanel"

const TABS = [["job", "Job"], ["company", "Company"]] as const

/** "Job" and "Company" under the header. `children` is the job; the company loads when asked for. Give it a key per job. */
export function JobTabs({ job, children }: { job: JobItem; children: React.ReactNode }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("job")
  return (
    <>
      <div className="flex gap-1 border-b border-hairline" role="group" aria-label="About this posting">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={cn("min-h-11 border-b-2 px-3 text-role-body-small", tab === id ? "border-accent font-medium text-ink" : "border-transparent text-ink-muted")}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-4" hidden={tab !== "job"}>{children}</div>
      {tab === "company" ? (
        <div className="mt-4">
          <CompanyPanel job={job} />
        </div>
      ) : null}
    </>
  )
}
