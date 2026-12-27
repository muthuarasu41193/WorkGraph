import { Suspense } from "react"

import { RefClaim } from "@/components/growth/RefClaim"
import { AppShell } from "@/components/shell/AppShell"
import { getSessionUser } from "@/lib/auth/session-server"
import { ambassadorsEnabled } from "@/lib/growth/flags"
import { loadUserProfile } from "@/lib/load-profile"
import { questionBankAvailable } from "@/lib/questions/server"
import { prepAvailable } from "@/lib/vault/prep-server"

/** AppShell with the signed-in person's name and headline. */
export async function SignedInShell({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  // The shell still works without a profile row; it falls back to the email.
  const profile = user ? await loadUserProfile(user.id).catch(() => null) : null
  const [showQuestions, showPrep] = await Promise.all([questionBankAvailable(), prepAvailable()])
  return (
    <Suspense>
      <AppShell
        userId={user?.id ?? null}
        email={user?.email ?? null}
        name={profile?.full_name ?? null}
        headline={profile?.headline ?? null}
        showQuestions={showQuestions}
        showPrep={showPrep}
      >
        {ambassadorsEnabled() ? <RefClaim /> : null}
        {children}
      </AppShell>
    </Suspense>
  )
}
