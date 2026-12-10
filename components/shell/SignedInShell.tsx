import { Suspense } from "react"

import { AppShell } from "@/components/shell/AppShell"
import { getSessionUser } from "@/lib/auth/session-server"
import { loadUserProfile } from "@/lib/load-profile"

/** AppShell with the signed-in person's name and headline. */
export async function SignedInShell({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  // The shell still works without a profile row; it falls back to the email.
  const profile = user ? await loadUserProfile(user.id).catch(() => null) : null
  return (
    <Suspense>
      <AppShell
        userId={user?.id ?? null}
        email={user?.email ?? null}
        name={profile?.full_name ?? null}
        headline={profile?.headline ?? null}
      >
        {children}
      </AppShell>
    </Suspense>
  )
}
