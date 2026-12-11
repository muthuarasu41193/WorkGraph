import { SignedInShell } from "@/components/shell/SignedInShell"

export const dynamic = "force-dynamic"

export default function AppGroupLayout({ children }: { children: React.ReactNode }) {
  return <SignedInShell>{children}</SignedInShell>
}
