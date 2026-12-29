"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Text } from "@/components/ui/text"
import { apiErrorMessage, readApiJson, withSupabaseAuthHeaders } from "@/lib/api-fetch"
import { QUESTION_MAX } from "@/lib/job-ask/limits"

const SUGGESTED = ["What would I be doing day to day?", "What experience is required?", "Does it say anything about remote work?"]

/** A question about one posting, answered from its text. Nothing is sent until the person asks. */
export function AskJob({ jobId, signedIn }: { jobId: string; signedIn: boolean }) {
  const router = useRouter()
  const [question, setQuestion] = useState("")
  const [asked, setAsked] = useState<{ question: string; answer: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function ask(text: string) {
    const wanted = text.trim()
    if (!wanted || busy) return
    if (!signedIn) {
      router.push(`/login?next=/jobs/${encodeURIComponent(jobId)}`)
      return
    }
    setQuestion(wanted)
    setBusy(true)
    setError(null)
    setAsked(null)
    try {
      const headers = await withSupabaseAuthHeaders({ "Content-Type": "application/json" })
      const res = await fetch("/api/jobs/ask", { method: "POST", headers, body: JSON.stringify({ jobId, question: wanted }) })
      const data = (await readApiJson(res)) as { answer?: string }
      if (!res.ok || !data.answer) {
        setError(apiErrorMessage(data) ?? "Could not answer that right now.")
        return
      }
      setAsked({ question: wanted, answer: data.answer })
    } catch {
      setError("Could not answer that right now. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-2">
      <Text as="h3" role="subheading">Ask about this job</Text>
      <Text role="caption" className="text-ink-subtle">
        Sends this posting and your question to Groq, the AI processor WorkGraph already uses. Nothing from your profile is sent.
      </Text>
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED.map((text) => (
          <button key={text} type="button" className="min-h-9 rounded-control border border-hairline px-3 text-left text-role-caption text-ink hover:bg-surface-sunken" disabled={busy} onClick={() => void ask(text)}>
            {text}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void ask(question)
        }}
      >
        <Input className="min-h-11 flex-1" aria-label="Your question about this job" placeholder="Your question" maxLength={QUESTION_MAX} value={question} onChange={(event) => setQuestion(event.target.value)} />
        <Button type="submit" variant="outline" className="min-h-11" disabled={busy || !question.trim()}>
          {busy ? "Asking…" : "Ask"}
        </Button>
      </form>
      <div aria-live="polite">
        {error ? <Text role="body-small" className="text-ink-muted">{error}</Text> : null}
        {asked ? (
          <div className="rounded-card border border-hairline p-3">
            <p className="text-role-caption text-ink-muted">{asked.question}</p>
            <p className="mt-1 whitespace-pre-line break-words text-role-body text-ink">{asked.answer}</p>
            <p className="mt-2 text-role-caption text-ink-subtle">Written by AI from the posting. Check it against the text below.</p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
