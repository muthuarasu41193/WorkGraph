import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { NotesBoard } from "@/components/notes/NotesBoard"
import { PageContainer } from "@/components/ui/page-container"
import { PageHeader } from "@/components/ui/page-header"
import { getSessionUser } from "@/lib/auth/session-server"

export const metadata: Metadata = { title: "Notes and to-dos", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function NotesPage() {
  const user = await getSessionUser()
  if (!user) redirect("/login?next=/notes")

  return (
    <main id="main-content" tabIndex={-1}>
      <PageContainer width="reading" className="py-8">
        <PageHeader title="Notes and to-dos" description="Your prep list and interview notes in one place." />
        <NotesBoard />
      </PageContainer>
    </main>
  )
}
