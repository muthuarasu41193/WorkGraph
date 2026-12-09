import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { FileCheckPanel } from "@/components/resume-studio/FileCheckPanel"
import { getSessionUser } from "@/lib/auth/session-server"
import { messages } from "@/lib/messages"
import { loadDocumentToCheck } from "@/lib/resume-studio/check-target"
import { resumeStudioServer } from "@/lib/resume-studio/server"
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity"
import { checkResumeFile } from "@/lib/talent-intelligence/services/ats-analyzer"

export const dynamic = "force-dynamic"

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

/** `/documents/check` checks the base resume. `?doc=<id>` checks one of your own documents. */
export default async function FileCheckPage({ searchParams }: { searchParams: SearchParams }) {
  const { doc } = await searchParams
  const id = Array.isArray(doc) ? doc[0] : doc

  const user = await getSessionUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(id ? `/documents/check?doc=${id}` : "/documents/check")}`)

  const { store, loadSeedSources } = await resumeStudioServer()
  const target = await loadDocumentToCheck({ userId: resolveAuthenticatedUserId(user), store, loadSeedSources, doc: id })
  if (target.kind === "not_found") notFound()
  if (target.kind === "unavailable") {
    return (
      <p role="alert" className="m-4 rounded-[var(--radius-card)] border border-danger bg-danger-wash p-3">
        {messages.resumeLoadError}
      </p>
    )
  }

  const { document } = target
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <h1 className="text-role-title">{document.title}</h1>
      <Link href={`/documents/resume/${document.id}`} className="inline-flex min-h-11 items-center self-start underline">
        {messages.fileCheckBack}
      </Link>
      <FileCheckPanel result={checkResumeFile(document.content)} />
    </div>
  )
}
