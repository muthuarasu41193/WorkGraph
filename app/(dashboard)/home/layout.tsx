import WorkGraphProviders from "@/components/providers/WorkGraphProviders"
import { PageContainer } from "@/components/ui/page-container"
import { SignedInShell } from "@/components/shell/SignedInShell"
import "@/components/profile/profile-theme.css"

export const dynamic = "force-dynamic"

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkGraphProviders>
      <SignedInShell>
        <main className="wg-dash-root">
          <PageContainer gap="none" className="py-6">{children}</PageContainer>
        </main>
      </SignedInShell>
    </WorkGraphProviders>
  )
}
