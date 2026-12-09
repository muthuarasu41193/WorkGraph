"use client"

import { useCallback, useMemo, useState } from "react"

import type { Apply } from "@/components/resume-studio/ItemEditor"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { apiErrorMessage, readApiJson, withSupabaseAuthHeaders } from "@/lib/api-fetch"
import type { ResumeDocument } from "@/lib/resume-studio/schema"
import {
  acceptSuggestion,
  addConfirmedSkill,
  parseTailorResponse,
  skillForGap,
  suggestionStatus,
  type TailorGap,
  type TailorResult,
  type TailorSuggestion,
} from "@/lib/resume-studio/tailor-panel"
import { trackApplied, type TrackOutcome } from "@/lib/resume-studio/track-applied"
import { parseTailoringLimitPayload, tailoringLimitNotice } from "@/lib/subscription/limit-notice"
import { PASS_UPGRADE_LABEL, upgradeHrefFromPayload } from "@/lib/subscription/upgrade"

const PRIVACY_FALLBACK =
  "Tailoring sends your resume text and this job description to Groq (the existing AI processor). Results are not stored: accept what you want to keep."

type Decision = "accepted" | "rejected"

export type JobPanelViewProps = {
  doc: ResumeDocument
  jobTitle: string
  company: string
  result: TailorResult | null
  decisions: Record<string, Decision>
  gapsDone: Record<string, "added" | "dismissed">
  loading: boolean
  error: string | null
  limitNotice: string | null
  upgradeHref: string | null
  tracked: TrackOutcome | null
  onRun: () => void
  onAccept: (suggestion: TailorSuggestion) => void
  onReject: (suggestion: TailorSuggestion) => void
  onAddSkill: (gap: TailorGap) => void
  onDismissGap: (gap: TailorGap) => void
  onTrack: () => void
}

const card = "rounded-[var(--radius-card)] border border-border-default bg-surface p-3"

function SuggestionCard(props: {
  doc: ResumeDocument
  suggestion: TailorSuggestion
  decision: Decision | undefined
  onAccept: (s: TailorSuggestion) => void
  onReject: (s: TailorSuggestion) => void
}) {
  const { suggestion, decision } = props
  const changed = suggestionStatus(props.doc, suggestion) === "changed"
  return (
    <li className={card}>
      {suggestion.jobRequirement ? (
        <p className="text-role-caption text-fg-secondary">For: {suggestion.jobRequirement}</p>
      ) : null}
      <p className="mt-1 text-role-caption text-fg-secondary">Before</p>
      <p className="text-role-body-small line-through decoration-fg-secondary/60">{suggestion.sourceText}</p>
      <p className="mt-2 text-role-caption text-fg-secondary">After</p>
      <p className="text-role-body-small">{suggestion.rewrite}</p>
      {decision === "accepted" ? (
        <p role="status" className="mt-2 text-role-caption text-fg-secondary">Applied to your resume. Undo is in the toolbar.</p>
      ) : decision === "rejected" ? (
        <p role="status" className="mt-2 text-role-caption text-fg-secondary">Skipped.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" className="min-h-11" disabled={changed} onClick={() => props.onAccept(suggestion)}>
            Accept
          </Button>
          <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => props.onReject(suggestion)}>
            Reject
          </Button>
          {changed ? <p className="text-role-caption text-fg-secondary">This line changed since the suggestion was made.</p> : null}
        </div>
      )}
    </li>
  )
}

function GapCard(props: {
  gap: TailorGap
  done: "added" | "dismissed" | undefined
  onAddSkill: (gap: TailorGap) => void
  onDismiss: (gap: TailorGap) => void
}) {
  const { gap, done } = props
  const skill = skillForGap(gap)
  return (
    <li className={card}>
      <p className="text-role-body-small font-medium">{gap.requirement}</p>
      <p className="text-role-caption text-fg-secondary">{gap.tip}</p>
      {done === "added" ? (
        <p role="status" className="mt-2 text-role-caption text-fg-secondary">Added to your skills.</p>
      ) : done === "dismissed" ? (
        <p role="status" className="mt-2 text-role-caption text-fg-secondary">Skipped.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {skill ? (
            <Button type="button" size="sm" className="min-h-11" onClick={() => props.onAddSkill(gap)}>
              I have this
            </Button>
          ) : (
            <p className="text-role-caption text-fg-secondary">Add a bullet in your own words if this is true for you.</p>
          )}
          <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => props.onDismiss(gap)}>
            Not for me
          </Button>
        </div>
      )}
    </li>
  )
}

const TRACK_TEXT: Record<TrackOutcome, string> = {
  created: "Added to your tracker as applied.",
  moved: "Moved from Saved to Applied in your tracker.",
  linked: "This job is already in your tracker. This resume is now linked to it.",
  failed: "Could not update your tracker. Try again.",
}

/** The presentational half: everything it shows comes from props, so it renders the same on the server. */
export function JobPanelView(props: JobPanelViewProps) {
  const { result } = props
  return (
    <section aria-label="Tailor for this job" className="flex flex-col gap-3">
      <div className={card}>
        <h2 className="text-role-subheading">{props.jobTitle}</h2>
        <p className="text-role-body-small text-fg-secondary">{props.company}</p>
        <p className="mt-2 text-role-caption text-fg-secondary">
          Suggestions rewrite lines already on your resume. Each one is checked against that line, so no
          employer, date, tool or number is invented. Missing skills are added only when you say you have them.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" className="min-h-11" disabled={props.loading} onClick={props.onRun}>
            {props.loading ? "Checking your resume…" : result ? "Run again" : "Suggest changes for this job"}
          </Button>
          <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={props.onTrack}>
            I applied
          </Button>
        </div>
        {props.tracked ? (
          <p role="status" className="mt-2 text-role-caption text-fg-secondary">{TRACK_TEXT[props.tracked]}</p>
        ) : null}
      </div>

      {props.error ? (
        <p role="alert" className="rounded-[var(--radius-card)] border border-danger bg-danger-wash p-3">{props.error}</p>
      ) : null}
      {props.limitNotice ? (
        <p role="status" className={card}>
          {props.limitNotice}{" "}
          {props.upgradeHref ? (
            <a className="text-accent underline" href={props.upgradeHref}>{PASS_UPGRADE_LABEL}</a>
          ) : null}
        </p>
      ) : null}

      {result ? (
        <>
          <p className="text-role-caption text-fg-secondary">{result.privacy ?? PRIVACY_FALLBACK}</p>
          {result.suggestions.length === 0 ? (
            <p className={card}>No safe rewrites were found. Your resume may already cover this job well.</p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Suggested rewrites">
              {result.suggestions.map((suggestion) => (
                <SuggestionCard
                  key={suggestion.sourceId}
                  doc={props.doc}
                  suggestion={suggestion}
                  decision={props.decisions[suggestion.sourceId]}
                  onAccept={props.onAccept}
                  onReject={props.onReject}
                />
              ))}
            </ul>
          )}
          {result.gaps.length > 0 ? (
            <ul className="flex flex-col gap-2" aria-label="Requirements not on your resume">
              {result.gaps.map((gap) => (
                <GapCard
                  key={gap.requirement}
                  gap={gap}
                  done={props.gapsDone[gap.requirement]}
                  onAddSkill={props.onAddSkill}
                  onDismiss={props.onDismissGap}
                />
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </section>
  )
}

/** The container: calls the tailoring route, holds accept and reject choices, and edits the document through `apply`. */
export function JobPanel(props: {
  documentId: string
  jobId: string
  jobTitle: string
  company: string
  doc: ResumeDocument
  apply: Apply
}) {
  const { documentId, jobId, apply } = props
  const [result, setResult] = useState<TailorResult | null>(null)
  const [decisions, setDecisions] = useState<Record<string, Decision>>({})
  const [gapsDone, setGapsDone] = useState<Record<string, "added" | "dismissed">>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [limitNotice, setLimitNotice] = useState<string | null>(null)
  const [upgradeHref, setUpgradeHref] = useState<string | null>(null)
  const [tracked, setTracked] = useState<TrackOutcome | null>(null)

  const run = useCallback(async () => {
    setLoading(true)
    setError(null)
    setLimitNotice(null)
    setUpgradeHref(null)
    try {
      const headers = await withSupabaseAuthHeaders({ "Content-Type": "application/json" })
      const res = await fetch("/api/tailoring", { method: "POST", headers, body: JSON.stringify({ jobId, documentId }) })
      const data = await readApiJson(res)
      if (res.status === 402) {
        const notice = parseTailoringLimitPayload(data)
        if (notice) {
          setLimitNotice(tailoringLimitNotice(notice.limit, notice.resetsAt))
          setUpgradeHref(upgradeHrefFromPayload(data))
          return
        }
      }
      if (!res.ok) {
        setError(apiErrorMessage(data) ?? "Could not check your resume for this job. Try again.")
        return
      }
      setResult(parseTailorResponse(data))
      setDecisions({})
      setGapsDone({})
    } catch {
      setError("Could not check your resume for this job. Try again.")
    } finally {
      setLoading(false)
    }
  }, [jobId, documentId])

  const accept = useCallback(
    (suggestion: TailorSuggestion) => {
      apply((doc) => acceptSuggestion(doc, suggestion))
      setDecisions((current) => ({ ...current, [suggestion.sourceId]: "accepted" }))
    },
    [apply],
  )
  const reject = useCallback((suggestion: TailorSuggestion) => {
    setDecisions((current) => ({ ...current, [suggestion.sourceId]: "rejected" }))
  }, [])
  const addSkill = useCallback(
    (gap: TailorGap) => {
      apply((doc) => addConfirmedSkill(doc, gap, () => crypto.randomUUID()))
      setGapsDone((current) => ({ ...current, [gap.requirement]: "added" }))
    },
    [apply],
  )
  const dismissGap = useCallback((gap: TailorGap) => {
    setGapsDone((current) => ({ ...current, [gap.requirement]: "dismissed" }))
  }, [])

  const track = useCallback(async () => {
    const outcome = await trackApplied(fetch, {
      jobId,
      company: props.company,
      role: props.jobTitle,
      jobUrl: null,
      documentId,
    })
    setTracked(outcome)
    if (outcome === "failed") toast({ title: "Could not update your tracker", variant: "error" })
  }, [jobId, documentId, props.company, props.jobTitle])

  const view = useMemo(
    () => ({
      doc: props.doc,
      jobTitle: props.jobTitle,
      company: props.company,
      result,
      decisions,
      gapsDone,
      loading,
      error,
      limitNotice,
      upgradeHref,
      tracked,
    }),
    [props.doc, props.jobTitle, props.company, result, decisions, gapsDone, loading, error, limitNotice, upgradeHref, tracked],
  )

  return (
    <JobPanelView
      {...view}
      onRun={() => void run()}
      onAccept={accept}
      onReject={reject}
      onAddSkill={addSkill}
      onDismissGap={dismissGap}
      onTrack={() => void track()}
    />
  )
}
