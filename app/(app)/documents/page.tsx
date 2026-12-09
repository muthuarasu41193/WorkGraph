import Link from "next/link"
import { redirect } from "next/navigation"
import { formatDistanceToNow } from "date-fns"

import { getSessionUser } from "@/lib/auth/session-server"
import { messages } from "@/lib/messages"
import { handleEnsureBase, handleListDocuments } from "@/lib/resume-studio/handlers"
import { resumeStudioServer } from "@/lib/resume-studio/server"
import type { ResumeDocumentSummary } from "@/lib/resume-studio/store"
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity"

export const dynamic = "force-dynamic"

const TEMPLATE_NAMES = { plain: "Plain", compact: "Compact" } as const

async function loadDocuments(userId: string | null): Promise<ResumeDocumentSummary[] | null> {
  const { store, loadSeedSources } = await resumeStudioServer()
  // The same handlers the API routes use, so there is no request to ourselves.
  const base = await handleEnsureBase({ userId, store, loadSeedSources })
  if (base.status !== 200) return null
  const list = await handleListDocuments({ userId, store })
  return list.status === 200 ? (list.body.documents as ResumeDocumentSummary[]) : null
}

export default async function DocumentsPage() {
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/documents")

  const documents = await loadDocuments(resolveAuthenticatedUserId(user))
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-role-title">{messages.shellDocuments}</h1>
        <Link href="/documents/check" className="inline-flex min-h-11 items-center underline">
          {messages.fileCheckLink}
        </Link>
      </div>
      {documents === null ? (
        <p role="alert" className="rounded-[var(--radius-card)] border border-danger bg-danger-wash p-3">
          {messages.resumeLoadError}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {documents.map((doc) => (
            <li key={doc.id}>
              <Link
                href={`/documents/resume/${doc.id}`}
                className="flex flex-col gap-1 rounded-[var(--radius-card)] border border-border-default bg-surface p-3 hover:bg-surface-hover"
              >
                <span className="font-medium">{doc.title}</span>
                <span className="text-role-caption text-fg-secondary">
                  {TEMPLATE_NAMES[doc.templateId]} template · edited {formatDistanceToNow(new Date(doc.updatedAt), { addSuffix: true })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
