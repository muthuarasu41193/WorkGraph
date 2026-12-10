import WorkGraphProviders from "@/components/providers/WorkGraphProviders"
import { SignedInShell } from "@/components/shell/SignedInShell"
import "@/components/profile/profile-theme.css"

export const dynamic = "force-dynamic"

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkGraphProviders>
      <SignedInShell>
        <main className="wg-dash-root mx-auto w-full max-w-[1280px] px-4 py-6 lg:px-12">{children}</main>
      </SignedInShell>
    </WorkGraphProviders>
  )
}
