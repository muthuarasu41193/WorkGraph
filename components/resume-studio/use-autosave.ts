"use client"

import { useEffect, useState } from "react"

import { withoutUnsavableLinks } from "@/lib/resume-studio/edit"
import { createAutosaver, type Autosaver, type AutosaveStatus, type SaveOutcome } from "@/lib/resume-studio/autosave"
import type { ResumeDocument, TemplateId } from "@/lib/resume-studio/schema"

type Input = {
  id: string
  version: number
  /** Read at save time, so a template change rides along with the next save. Must be a stable function. */
  getTemplateId: () => TemplateId
}

async function putDocument(id: string, doc: ResumeDocument, expectedVersion: number, templateId: TemplateId): Promise<SaveOutcome> {
  const response = await fetch(`/api/resume-documents/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedVersion, content: withoutUnsavableLinks(doc), templateId }),
  })
  if (response.status === 409) return { ok: false, reason: "stale" }
  if (!response.ok) return { ok: false, reason: "error" }
  const body = (await response.json()) as { document?: { version?: number } }
  const version = body.document?.version
  return typeof version === "number" ? { ok: true, version } : { ok: false, reason: "error" }
}

/** Thin React wrapper over `createAutosaver`. It holds one saver for the life of the editor. */
export function useAutosave({ id, version, getTemplateId }: Input): { schedule: Autosaver["schedule"]; status: AutosaveStatus } {
  const [status, setStatus] = useState<AutosaveStatus>("saved")
  const [saver] = useState(() =>
    createAutosaver({
      version,
      onStatus: setStatus,
      save: (doc, expectedVersion) => putDocument(id, doc, expectedVersion, getTemplateId()),
    }),
  )

  // Warn before leaving with edits that are not saved yet, and try to save them on the way out.
  useEffect(() => {
    if (status === "saved") return
    const warn = (event: BeforeUnloadEvent) => {
      void saver.flush()
      event.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [saver, status])

  return { schedule: saver.schedule, status }
}
