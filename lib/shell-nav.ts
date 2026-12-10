import { messages } from "@/lib/messages"

export type ShellDest = {
  href: string
  label: string
  short: string
  /** Shown in the phone tab bar, which keeps one slot for "More". */
  tab: boolean
  /** "primary" is the sidebar; "account" is the menu under the user's name. */
  group: "primary" | "account"
}

/** The six sidebar items of the approved design, then the account menu. */
export const SHELL_DESTINATIONS: ShellDest[] = [
  { href: "/home", label: "Dashboard", short: "Home", tab: true, group: "primary" },
  { href: "/jobs", label: "Find jobs", short: "Jobs", tab: true, group: "primary" },
  { href: "/interview-vault", label: "Interview vault", short: "Vault", tab: true, group: "primary" },
  { href: "/documents", label: "Resume Builder", short: "Resume", tab: false, group: "primary" },
  { href: "/profile?view=cover-letters", label: "Cover Letter Builder", short: "Letters", tab: false, group: "primary" },
  { href: "/interview-vault/dashboard", label: "My contributions", short: "Mine", tab: true, group: "primary" },
  { href: "/tracker", label: messages.shellTracker, short: messages.shellTracker, tab: false, group: "account" },
  { href: "/prep-pack", label: "Interview prep", short: messages.shellPrep, tab: false, group: "account" },
  { href: "/insights", label: messages.shellInsights, short: messages.shellInsights, tab: false, group: "account" },
  { href: "/alerts", label: "Alerts", short: "Alerts", tab: false, group: "account" },
  { href: "/profile?view=workgraph-direct", label: "WorkGraph Direct", short: "WorkGraph Direct", tab: false, group: "account" },
  { href: "/profile?view=resume-intelligence", label: "Resume Intelligence", short: "Resume Intelligence", tab: false, group: "account" },
  { href: "/profile?view=job-discovery", label: "Hidden jobs discovery", short: "Hidden jobs discovery", tab: false, group: "account" },
  { href: "/profile?view=job-news", label: "Job news", short: "Job news", tab: false, group: "account" },
  { href: "/profile?view=hidden-jobs", label: "Dismissed jobs", short: "Dismissed jobs", tab: false, group: "account" },
  { href: "/profile?view=vault", label: "Prep notes", short: "Prep notes", tab: false, group: "account" },
  { href: "/profile?view=profile", label: messages.shellProfile, short: messages.shellProfile, tab: false, group: "account" },
  { href: "/profile?view=settings", label: messages.shellSettings, short: messages.shellSettings, tab: false, group: "account" },
]

/** Two-letter avatar text from the name, else the email. */
export function shellInitials(name: string | null | undefined, email: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean)
  const fromName = words.slice(0, 2).map((word) => word[0]).join("")
  return (fromName || email?.trim()[0] || "WG").toUpperCase()
}

export function shellTitle(pathname: string): string {
  if (pathname.startsWith("/jobs/")) return messages.shellJob
  if (pathname.startsWith("/jobs")) return messages.shellJobs
  if (pathname.startsWith("/tracker")) return messages.shellTracker
  if (pathname.startsWith("/documents")) return messages.shellDocuments
  if (pathname.startsWith("/alerts")) return "Alerts"
  if (pathname.startsWith("/onboarding")) return messages.shellOnboarding
  if (pathname.startsWith("/insights")) return messages.shellInsights
  return messages.shellHome
}

export function shellActive(pathname: string, href: string, search = ""): boolean {
  const view = new URLSearchParams(search).get("view")
  const [path = href, query] = href.split("?")
  const wantedView = new URLSearchParams(query ?? "").get("view")
  if (wantedView) return pathname === path && view === wantedView
  // /profile without a view shows the dashboard.
  if (path === "/home") return pathname === "/home" || (pathname === "/profile" && !view)
  if (pathname !== path && !pathname.startsWith(`${path}/`)) return false
  // A longer destination, such as My contributions, wins over its parent.
  return !SHELL_DESTINATIONS.some(
    (other) =>
      other.href.length > path.length &&
      other.href.startsWith(`${path}/`) &&
      (pathname === other.href || pathname.startsWith(`${other.href}/`)),
  )
}

/** Subsequence match. Exact includes rank above a loose fuzzy hit. */
export function fuzzyScore(query: string, text: string): number {
  const q = query.trim().toLowerCase()
  const t = text.toLowerCase()
  if (!q) return 1
  const at = t.indexOf(q)
  if (at >= 0) return 100 - Math.min(at, 90)
  let qi = 0
  for (let i = 0; i < t.length && qi < q.length; i += 1) {
    if (t[i] === q[qi]) qi += 1
  }
  return qi === q.length ? 10 : 0
}
