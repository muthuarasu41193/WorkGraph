import { PageContainer } from "@/components/ui/page-container"
import Link from "next/link"
import { Logo } from "@/components/ui/Logo"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { messages } from "@/lib/messages"

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1}>
      <PageContainer width="reading" gap="none" className="py-8">
        <Logo className="inline-flex min-h-11" />
        <Text as="h1" role="title" className="mt-10">{messages.statesNotFoundTitle}</Text>
        <Text role="body" className="mt-3 text-ink-muted">{messages.statesNotFoundBody}</Text>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Button asChild className="min-h-11">
            <Link href="/jobs">{messages.statesSearchJobs}</Link>
          </Button>
          <Link href="/" className="inline-flex min-h-11 items-center text-accent underline underline-offset-4">
            {messages.statesGoHome}
          </Link>
        </div>
      </PageContainer>
    </main>
  )
}
