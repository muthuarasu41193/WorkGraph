"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Plus, Printer, Redo2, Trash2, Undo2 } from "lucide-react"

import { FileCheckPanel } from "@/components/resume-studio/FileCheckPanel"
import { JobPanel } from "@/components/resume-studio/JobPanel"
import { ResumePaper } from "@/components/resume-studio/ResumePaper"
import { SectionEditor } from "@/components/resume-studio/SectionEditor"
import { SortableList } from "@/components/resume-studio/SortableList"
import type { Apply } from "@/components/resume-studio/ItemEditor"
import { useAutosave } from "@/components/resume-studio/use-autosave"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { messages } from "@/lib/messages"
import { addCustomSection, commit, moveSection, redo, replacePresent, startHistory, undo, updateHeader, type History } from "@/lib/resume-studio/edit"
import { RESUME_LIMITS, RESUME_TEMPLATES, type ResumeDocument, type TemplateId } from "@/lib/resume-studio/schema"
import type { StoredResumeDocument } from "@/lib/resume-studio/store"
import { checkResumeFile } from "@/lib/talent-intelligence/services/ats-analyzer"

/** Typing in one field within this window is a single undo step. */
const COALESCE_MS = 1_000
const MAX_LINKS = 10

const TEMPLATE_LABELS: Record<TemplateId, string> = { plain: "Plain", compact: "Compact" }

type EditorState = { history: History; mergeKey: string; at: number }
type Tab = "edit" | "preview" | "check" | "job"

const TAB_LABELS: Record<Tab, string> = {
  edit: messages.resumeTabEdit,
  preview: messages.resumeTabPreview,
  check: messages.resumeTabCheck,
  job: "Job",
}

const STATUS_TEXT = {
  saved: messages.resumeStatusSaved,
  saving: messages.resumeStatusSaving,
  unsaved: messages.resumeStatusUnsaved,
  error: messages.resumeStatusError,
  conflict: messages.resumeConflict,
} as const

function HeaderForm({ doc, apply }: { doc: ResumeDocument; apply: Apply }) {
  const { header } = doc
  const field = (label: string, key: "name" | "headline" | "email" | "phone" | "location", max: number) => (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <Label>{label}</Label>
      <Input value={header[key]} maxLength={max} onChange={(event) => apply((d) => updateHeader(d, { [key]: event.target.value }), `header:${key}`)} />
    </div>
  )
  const setLink = (index: number, patch: Partial<{ label: string; url: string }>) =>
    apply((d) => updateHeader(d, { links: d.header.links.map((link, at) => (at === index ? { ...link, ...patch } : link)) }), `link:${index}`)
  return (
    <section aria-label="Contact details" className="mb-3 flex flex-col gap-3 rounded-[var(--radius-card)] border border-border-default bg-surface p-3">
      <div className="flex flex-wrap gap-3">{field("Name", "name", 200)}{field("Headline", "headline", RESUME_LIMITS.heading)}</div>
      <div className="flex flex-wrap gap-3">{field("Email", "email", 254)}{field("Phone", "phone", 40)}{field("Location", "location", 200)}</div>
      {header.links.map((link, index) => (
        <div key={index} className="flex items-end gap-2">
          <div className="flex w-1/3 flex-col gap-1">
            <Label>Link label</Label>
            <Input value={link.label} maxLength={60} onChange={(event) => setLink(index, { label: event.target.value })} />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <Label>Link address</Label>
            <Input value={link.url} maxLength={500} placeholder="https://" onChange={(event) => setLink(index, { url: event.target.value })} />
          </div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove link ${index + 1}`}
            onClick={() => apply((d) => updateHeader(d, { links: d.header.links.filter((_, at) => at !== index) }))}>
            <Trash2 aria-hidden />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={header.links.length >= MAX_LINKS}
        onClick={() => apply((d) => updateHeader(d, { links: [...d.header.links, { label: "", url: "" }] }))}>
        <Plus aria-hidden /> Add link
      </Button>
    </section>
  )
}

export function ResumeEditor({ initial, initialTab }: { initial: StoredResumeDocument; initialTab?: "job" }) {
  const [state, setState] = useState<EditorState>(() => ({ history: startHistory(initial.content), mergeKey: "", at: 0 }))
  const [templateId, setTemplateId] = useState<TemplateId>(initial.templateId)
  const [tab, setTab] = useState<Tab>(initialTab === "job" && initial.targetJobId ? "job" : "edit")
  const [newTitle, setNewTitle] = useState("")
  const templateRef = useRef<TemplateId>(initial.templateId)
  const getTemplateId = useCallback(() => templateRef.current, [])
  const { schedule, status } = useAutosave({ id: initial.id, version: initial.version, getTemplateId })

  const doc = state.history.present
  // Pure and cheap; the document identity changes only on an edit, so other re-renders reuse the result.
  const fileCheck = useMemo(() => checkResumeFile(doc), [doc])
  const scheduled = useRef(initial.content)
  useEffect(() => {
    if (doc === scheduled.current) return
    scheduled.current = doc
    schedule(doc)
  }, [doc, schedule])

  const apply: Apply = useCallback((change, mergeKey = "") => {
    const now = Date.now()
    setState((current) => {
      const next = change(current.history.present)
      if (next === current.history.present) return current
      const merge = mergeKey !== "" && mergeKey === current.mergeKey && now - current.at < COALESCE_MS && current.history.past.length > 0
      const history = merge ? replacePresent(current.history, next) : commit(current.history, next)
      return { history, mergeKey, at: now }
    })
  }, [])

  const step = (move: (h: History) => History) => setState((current) => ({ history: move(current.history), mergeKey: "", at: 0 }))

  function chooseTemplate(next: TemplateId) {
    if (next === templateRef.current) return
    templateRef.current = next
    setTemplateId(next)
    schedule(doc)
  }

  function printResume() {
    flushSync(() => setTab("preview"))
    window.print()
  }

  const conflict = status === "conflict"
  // Only a copy made for a job has a Job tab.
  const tabs: Tab[] = initial.targetJobId ? ["edit", "preview", "check", "job"] : ["edit", "preview", "check"]
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={state.history.past.length === 0} onClick={() => step(undo)}>
          <Undo2 aria-hidden /> {messages.resumeUndo}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={state.history.future.length === 0} onClick={() => step(redo)}>
          <Redo2 aria-hidden /> {messages.resumeRedo}
        </Button>
        <div role="group" aria-label={messages.resumeTemplate} className="flex gap-1">
          {RESUME_TEMPLATES.map((id) => (
            <Button key={id} type="button" size="sm" variant={templateId === id ? "default" : "outline"} aria-pressed={templateId === id} onClick={() => chooseTemplate(id)}>
              {TEMPLATE_LABELS[id]}
            </Button>
          ))}
        </div>
        <p role="status" className="text-role-caption text-fg-secondary">{STATUS_TEXT[status]}</p>
        <Button type="button" size="sm" className="ml-auto" onClick={printResume}>
          <Printer aria-hidden /> {messages.resumeSavePdf}
        </Button>
      </div>

      {conflict && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-danger bg-danger-wash p-3">
          <p>{messages.resumeConflict}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard?.writeText(JSON.stringify(doc, null, 2))}>
            {messages.resumeCopyMine}
          </Button>
          <Button type="button" size="sm" onClick={() => window.location.reload()}>{messages.resumeReload}</Button>
        </div>
      )}

      <div role="tablist" aria-label="Resume view" className="flex gap-1 lg:hidden">
        {tabs.map((id) => (
          <Button key={id} type="button" role="tab" size="sm" variant={tab === id ? "default" : "outline"} aria-selected={tab === id} onClick={() => setTab(id)}>
            {TAB_LABELS[id]}
          </Button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={tab === "edit" ? "block" : "hidden lg:block"}>
          <HeaderForm doc={doc} apply={apply} />
          <SortableList
            ids={doc.sections.map((section) => section.id)}
            onMove={(from, to) => apply((d) => moveSection(d, from, to))}
            renderRow={(_, index, handle) => (
              <SectionEditor section={doc.sections[index]} index={index} count={doc.sections.length} handle={handle} apply={apply} />
            )}
          />
          <form
            className="mt-2 flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              apply((d) => addCustomSection(d, { id: crypto.randomUUID(), title: newTitle }))
              setNewTitle("")
            }}
          >
            <div className="flex flex-1 flex-col gap-1">
              <Label>New section title</Label>
              <Input value={newTitle} maxLength={RESUME_LIMITS.title} onChange={(event) => setNewTitle(event.target.value)} />
            </div>
            <Button type="submit" variant="outline" size="sm" disabled={!newTitle.trim() || doc.sections.length >= RESUME_LIMITS.sections}>
              <Plus aria-hidden /> {messages.resumeAddSection}
            </Button>
          </form>
        </div>
        <div className="flex flex-col gap-4">
          <div className={tab === "preview" ? "block" : "hidden lg:block"}>
            <div className="overflow-auto rounded-[var(--radius-card)] border border-border-default">
              <ResumePaper doc={doc} templateId={templateId} />
            </div>
          </div>
          <div className={tab === "check" ? "block" : "hidden lg:block"}>
            <FileCheckPanel result={fileCheck} />
          </div>
          {initial.targetJobId ? (
            <div className={tab === "job" ? "block" : "hidden lg:block"}>
              <JobPanel
                documentId={initial.id}
                jobId={initial.targetJobId}
                jobTitle={initial.targetJobTitle ?? "This job"}
                company={initial.targetCompany ?? ""}
                doc={doc}
                apply={apply}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
