import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { NotesBoard } from "@/components/notes/NotesBoard"
import { Text } from "@/components/ui/text"
import { getSessionUser } from "@/lib/auth/session-server"

export const metadata: Metadata = { title: "Notes and to-dos", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function NotesPage() {
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/notes")

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl px-4 py-8">
      <Text as="h1" role="title">Notes and to-dos</Text>
      <Text role="body" className="mt-2 text-ink-muted">Your prep list and interview notes in one place.</Text>
      <div className="mt-6">
        <NotesBoard />
      </div>
    </main>
  )
}
