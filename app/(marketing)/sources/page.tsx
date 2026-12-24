import type { Metadata } from "next"
import Link from "next/link"
import { PageContainer } from "@/components/ui/page-container"
import { PageHeader } from "@/components/ui/page-header"
import { SOURCE_LABELS } from "@/lib/job-card-data"

export const metadata: Metadata = { title: "Where jobs come from" }

export default function SourcesPage() {
  const sources = Object.entries(SOURCE_LABELS)
  return (
    <main id="main-content" tabIndex={-1}>
      <PageContainer width="reading" gap="none" className="py-8">
        <PageHeader
          title="Where jobs come from"
          description="These are ingest sources for the public jobs index. A name here is not a customer, a partner logo, or a claim that the employer has a relationship with WorkGraph."
        />
        <ul className="mt-8 grid gap-x-6 sm:grid-cols-2">
          {sources.map(([id, label]) => (
            <li key={id} className="border-t border-hairline py-2 text-role-body-small">{label}</li>
          ))}
        </ul>
        <Link href="/jobs" className="mt-6 inline-flex min-h-11 items-center text-accent underline-offset-4 hover:underline">Search the index</Link>
      </PageContainer>
    </main>
  )
}
