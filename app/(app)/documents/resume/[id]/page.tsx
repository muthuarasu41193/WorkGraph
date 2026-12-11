import { notFound, redirect } from "next/navigation"

import { ResumeEditor } from "@/components/resume-studio/ResumeEditor"
import { getSessionUser } from "@/lib/auth/session-server"
import { messages } from "@/lib/messages"
import { handleGetDocument } from "@/lib/resume-studio/handlers"
import { resumeStudioServer } from "@/lib/resume-studio/server"
import type { StoredResumeDocument } from "@/lib/resume-studio/store"
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity"

export const dynamic = "force-dynamic"

export default async function ResumeEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { id } = await params
  const { tab } = await searchParams
  const user = await getSessionUser()
  if (!user) redirect(`/login?next=/documents/resume/${encodeURIComponent(id)}`)

  const { store } = await resumeStudioServer()
  const result = await handleGetDocument({ userId: resolveAuthenticatedUserId(user), store, id })
  if (result.status === 404) notFound()
  if (result.status !== 200) {
    return (
      <p role="alert" className="m-4 rounded-[var(--radius-card)] border border-danger bg-danger-wash p-3">
        {messages.resumeLoadError}
      </p>
    )
  }
  return <ResumeEditor initial={result.body.document as StoredResumeDocument} initialTab={tab === "job" ? "job" : undefined} />
}
