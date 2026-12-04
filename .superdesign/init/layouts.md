> Generated from GitHub `origin/main` (commit 8fcd9c9), not the local checkout.

# Shared layouts

### `app/layout.tsx`

```tsx
import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SITE } from "@/lib/constants";
import { metadataBaseUrl, routeShareMetadata } from "@/lib/seo";
import { PageShell } from "@/components/layout/PageShell";
import { PageTransition } from "@/components/layout/PageTransition";
import { OfflineBanner } from "@/components/states/OfflineBanner";
import { ServiceWorkerRegister } from "@/components/states/ServiceWorkerRegister";
import { Toaster } from "@/components/ui/toaster";
import JsonLd from "@/components/seo/JsonLd";
import ThemeProvider from "@/components/theme/ThemeProvider";
import { ThemeScript } from "@/components/theme/ThemeScript";

// Latin woff2 subsets committed in app/fonts. next/font/google is avoided:
// Turbopack can fail when Google returns extensionless /l/font?kit= CSS URLs.
const inter = localFont({
  src: [
    { path: "./fonts/inter/inter-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/inter/inter-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/inter/inter-latin-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
  preload: true,
});

const newsreader = localFont({
  src: [{ path: "./fonts/newsreader/newsreader-latin.woff2", weight: "600", style: "normal" }],
  variable: "--font-display-face",
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman",
});

const jetbrainsMono = localFont({
  src: [
    { path: "./fonts/jetbrains-mono/jetbrains-mono-latin.woff2", weight: "400", style: "normal" },
    { path: "./fonts/jetbrains-mono/jetbrains-mono-latin.woff2", weight: "500", style: "normal" },
    { path: "./fonts/jetbrains-mono/jetbrains-mono-latin.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-jetbrains",
  display: "swap",
  preload: false,
});

const SEO_TITLE = "WorkGraph — Search the live job index";
const SEO_DESCRIPTION =
  "Search the live job index. A match note is an estimate when a profile is available to compare. Interview vault guides are separate from the index.";

const share = routeShareMetadata("./");

export const metadata: Metadata = {
  title: SEO_TITLE,
  description: SEO_DESCRIPTION,
  metadataBase: metadataBaseUrl(),
  alternates: share.alternates,
  openGraph: {
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    url: share.openGraph?.url,
    siteName: SITE.name,
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: SEO_TITLE,
      },
    ],
  },
  twitter: {
    ...share.twitter,
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn(inter.variable, newsreader.variable, jetbrainsMono.variable)} suppressHydrationWarning>
      <body className={cn(inter.className, "min-h-dvh bg-background text-foreground antialiased")}>
        <ThemeScript />
        <ThemeProvider>
          <JsonLd />
          <PageTransition>
            {children}
          </PageTransition>
          <OfflineBanner />
          <ServiceWorkerRegister />
          <Toaster />
          <PageShell />
        </ThemeProvider>
      </body>
    </html>
  );
}

```

### `app/(app)/layout.tsx`

```tsx
import { Suspense } from "react"
import { AppShell } from "@/components/shell/AppShell"
import { getSessionUser } from "@/lib/auth/session-server"

export const dynamic = "force-dynamic"

export default async function AppGroupLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  return (
    <Suspense>
      <AppShell userId={user?.id ?? null} email={user?.email ?? null}>
        {children}
      </AppShell>
    </Suspense>
  )
}

```

### `app/(marketing)/layout.tsx`

```tsx
import { SkipLink } from "@/components/a11y/SkipLink"
import AnnouncementBar from "@/components/layout/AnnouncementBar"
import Footer from "@/components/layout/Footer"
import Navbar from "@/components/layout/Navbar"
import { SiteHeader } from "@/components/layout/SiteHeader"
import { getRealCounts } from "@/lib/social-proof"

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const counts = await getRealCounts()
  return (
    <div className="min-h-screen bg-surface text-ink">
      <SkipLink />
      <SiteHeader>
        <AnnouncementBar signups={counts.signups} />
        <Navbar />
      </SiteHeader>
      {children}
      <Footer signups={counts.signups} />
    </div>
  )
}

```

### `app/admin/layout.tsx`

```tsx
/**
 * Admin surfaces are unlisted. No product nav links here.
 * Access is enforced per page (ADMIN_EMAILS → notFound).
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}

```

### `app/employer/layout.tsx`

```tsx
export default function EmployerRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-surface text-ink">{children}</div>
}

```

### `app/employer/(public)/layout.tsx`

```tsx
import { LegalNav } from "@/components/legal/LegalDocument";

export default function EmployerPublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      {children}
      <footer className="border-t border-border-default px-4 py-4">
        <LegalNav className="mx-auto max-w-6xl" />
      </footer>
    </div>
  );
}

```

### `app/employer/(workspace)/layout.tsx`

```tsx
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session-server";
import { getEmployerProfileForUser } from "@/lib/employer/employer-server";
import EmployerShell from "@/components/employer/EmployerShell";
import { LegalNav } from "@/components/legal/LegalDocument";
import { supabaseConfigured } from "@/lib/supabase-enabled";

export const dynamic = "force-dynamic";

export default async function EmployerWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) redirect("/login?next=/employer/dashboard");

  if (!supabaseConfigured()) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-8 text-center text-sm text-muted-foreground">
        Employer features require Supabase. Configure your environment to continue.
      </div>
    );
  }

  let companyName: string | undefined;
  try {
    const profile = await getEmployerProfileForUser();
    if (!profile) redirect("/employer/onboarding");
    companyName = profile.company_name;
  } catch {
    redirect("/employer/onboarding");
  }

  return (
    <div className="min-h-dvh">
      <EmployerShell companyName={companyName}>{children}</EmployerShell>
      <footer className="border-t border-border-default bg-background px-4 py-4">
        <LegalNav className="mx-auto max-w-6xl" />
      </footer>
    </div>
  );
}

```

### `app/interview-vault/layout.tsx`

```tsx
import type { Metadata } from "next";
import { SkipLink } from "@/components/a11y/SkipLink";
import VaultNav from "@/components/vault/VaultNav";
import WorkGraphProviders from "@/components/providers/WorkGraphProviders";
import Footer from "@/components/layout/Footer";
import { routeShareMetadata } from "@/lib/seo";

const VAULT_TITLE = "Interview Vault | WorkGraph";
const VAULT_DESCRIPTION =
  "Buy and sell real interview experiences from candidates who got the offer.";
const share = routeShareMetadata("./");

export const metadata: Metadata = {
  title: VAULT_TITLE,
  description: VAULT_DESCRIPTION,
  alternates: share.alternates,
  openGraph: {
    title: VAULT_TITLE,
    description: VAULT_DESCRIPTION,
    url: share.openGraph?.url,
  },
  twitter: {
    ...share.twitter,
    title: VAULT_TITLE,
    description: VAULT_DESCRIPTION,
  },
};

export default function InterviewVaultLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkGraphProviders>
      <div className="min-h-dvh bg-background">
        <SkipLink />
        <VaultNav />
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-8 outline-none">{children}</main>
        <Footer />
      </div>
    </WorkGraphProviders>
  );
}

```

### `app/legal/layout.tsx`

```tsx
/* LEGAL REVIEW REQUIRED — DO NOT SHIP WITHOUT COUNSEL SIGN-OFF. */

import { SkipLink } from "@/components/a11y/SkipLink";
import Footer from "@/components/layout/Footer";
import { Logo } from "@/components/ui/Logo";
import { LegalNav } from "@/components/legal/LegalDocument";
import { getRealCounts } from "@/lib/social-proof";

export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  const counts = await getRealCounts();
  return (
    <div className="min-h-dvh bg-background">
      <SkipLink />
      <header className="border-b border-border-default bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between md:px-6">
          <Logo />
          <LegalNav />
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="outline-none">{children}</main>
      <Footer signups={counts.signups} />
    </div>
  );
}

```

### `app/prep-pack/layout.tsx`

```tsx
import type { Metadata } from "next";
import Link from "next/link";

import { SkipLink } from "@/components/a11y/SkipLink";
import { WorkGraphLogo } from "@/components/brand/WorkGraphLogo";
import Footer from "@/components/layout/Footer";
import WorkGraphProviders from "@/components/providers/WorkGraphProviders";
import { Button } from "@/components/ui/button";
import { routeShareMetadata } from "@/lib/seo";

const TITLE = "Interview prep pack | WorkGraph";
const DESCRIPTION =
  "Build a free, role-specific interview prep pack from a job description or role. Matching guides and a checklist. Estimates only.";
const share = routeShareMetadata("/prep-pack");

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: share.alternates,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: share.openGraph?.url,
  },
  twitter: {
    ...share.twitter,
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function PrepPackLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkGraphProviders>
      <div className="min-h-dvh bg-background">
        <SkipLink />
        <header className="sticky top-0 z-modal border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
            <Link href="/prep-pack" className="flex items-center gap-2 shrink-0">
              <WorkGraphLogo className="h-7 w-auto" />
              <span className="hidden text-sm font-semibold sm:inline">Prep pack</span>
            </Link>
            <nav className="flex items-center gap-1" aria-label="Prep pack">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/interview-vault">Interview Vault</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/jobs">Jobs</Link>
              </Button>
            </nav>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
      </div>
    </WorkGraphProviders>
  );
}

```

### `app/profile/layout.tsx`

```tsx
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import HomeDashboard from "@/components/dashboard/home/HomeDashboard";
import ProfileShell from "../../components/profile/premium/ProfileShell";
import WorkGraphProviders from "../../components/providers/WorkGraphProviders";
import { getSessionUser } from "../../lib/auth/session-server";
import { loadProfileJobDashboard } from "../../lib/job-dashboard";
import { tailorHrefForUser } from "@/lib/job-tailor-link";
import { loadUserProfile } from "../../lib/load-profile";
import { supabaseConfigured } from "../../lib/supabase-enabled";
import { createServerSupabaseClient } from "../../lib/supabase";
import { loadSemanticJobMatches } from "../../lib/workgraph-dashboard";
import "../../components/profile/profile-theme.css";

export const dynamic = "force-dynamic";

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) redirect("/login?next=/profile");

  const profile = await loadUserProfile(sessionUser.id);
  if (!profile) redirect("/create-profile");

  let jobDashboard: Awaited<ReturnType<typeof loadProfileJobDashboard>> = {
    pipeline: { applied: 0, interview: 0, offers: 0, saved: 0 },
    recommended: [],
    communityPosts: [],
    liveListings: 0,
    matchedListings: 0,
    listingsBySource: {},
    feedKind: "live",
    feedDemoHint: "empty_table",
  };

  const tailorHrefPromise = tailorHrefForUser(sessionUser.id, profile);

  if (supabaseConfigured()) {
    const supabase = createServerSupabaseClient(await cookies());
    jobDashboard = await loadProfileJobDashboard(supabase, sessionUser.id, {
      skills: profile.skills,
      headline: profile.headline,
      summary: profile.summary,
    });
  }

  const [semanticJobMatches, tailorHref] = await Promise.all([
    loadSemanticJobMatches(profile, 12),
    tailorHrefPromise,
  ]);

  const homeDashboard = (
    <HomeDashboard
      profile={profile}
      recommendedJobs={jobDashboard.recommended}
      semanticJobMatches={semanticJobMatches}
      jobPipeline={jobDashboard.pipeline}
      matchedListings={jobDashboard.matchedListings}
      feedKind={jobDashboard.feedKind}
    />
  );

  return (
    <WorkGraphProviders>
      <div className="wg-profile-root">
        <ProfileShell
          profile={profile}
          userId={sessionUser.id}
          recommendedJobs={jobDashboard.recommended}
          semanticJobMatches={semanticJobMatches}
          jobPipeline={jobDashboard.pipeline}
          liveListings={jobDashboard.liveListings}
          matchedListings={jobDashboard.matchedListings}
          listingsBySource={jobDashboard.listingsBySource}
          feedKind={jobDashboard.feedKind}
          feedDemoHint={jobDashboard.feedDemoHint}
          communityPosts={jobDashboard.communityPosts}
          catalogUpdatedAt={jobDashboard.catalogUpdatedAt ?? null}
          tailorHref={tailorHref}
          homeDashboard={homeDashboard}
        />
        {children}
      </div>
    </WorkGraphProviders>
  );
}

```

### `components/shell/AppShell.tsx`

```tsx
"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Menu, Search } from "lucide-react"
import { SkipLink } from "@/components/a11y/SkipLink"
import { ShellCommandPalette } from "@/components/shell/ShellCommandPalette"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { signOutClient } from "@/lib/auth/client"
import { readShellScroll, saveShellScroll, shellScrollId } from "@/lib/shell-scroll"
import { SHELL_DESTINATIONS, shellActive, shellTitle } from "@/lib/shell-nav"
import { cn } from "@/lib/utils"

const COLLAPSE_KEY = "wg-shell-collapsed"

function subscribeCollapse(onStoreChange: () => void) {
  window.addEventListener("wg-shell-collapse", onStoreChange)
  return () => window.removeEventListener("wg-shell-collapse", onStoreChange)
}

function collapsedSnapshot() {
  return window.localStorage.getItem(COLLAPSE_KEY) === "1"
}

export function AppShell({
  userId,
  email,
  children,
}: {
  userId: string | null
  email: string | null
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const router = useRouter()
  const collapsed = useSyncExternalStore(subscribeCollapse, collapsedSnapshot, () => false)
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const [chord, setChord] = useState<"g" | null>(null)
  const helpCloseRef = useRef<HTMLButtonElement>(null)
  const tabs = SHELL_DESTINATIONS.filter((dest) => dest.tab)

  function toggleCollapsed() {
    window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "0" : "1")
    window.dispatchEvent(new Event("wg-shell-collapse"))
  }

  useEffect(() => {
    const id = shellScrollId(pathname, search)
    const top = readShellScroll(id)
    if (top != null) window.scrollTo(0, top)
    return () => {
      saveShellScroll(id, window.scrollY)
    }
  }, [pathname, search])

  useEffect(() => {
    if (!help) return
    helpCloseRef.current?.focus()
  }, [help])

  useEffect(() => {
    function onHelpRequest() {
      setHelp(true)
    }
    window.addEventListener("wg-shell-help", onHelpRequest)
    return () => window.removeEventListener("wg-shell-help", onHelpRequest)
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      const typing = Boolean(
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable),
      )
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setPalette(true)
        return
      }
      if (event.key === "Escape") {
        setPalette(false)
        setHelp(false)
        setChord(null)
        return
      }
      if (typing) return
      if (event.key === "?") {
        event.preventDefault()
        setHelp(true)
        return
      }
      if (event.key === "/") {
        event.preventDefault()
        setPalette(true)
        document.getElementById("shell-search")?.focus()
        return
      }
      if (event.key === "g") {
        setChord("g")
        return
      }
      if (chord === "g" && event.key === "j") {
        setChord(null)
        router.push("/jobs")
        return
      }
      if (chord === "g" && event.key === "t") {
        setChord(null)
        router.push("/tracker")
        return
      }
      if (chord === "g") setChord(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [chord, router])

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-surface text-ink">
        <SkipLink />
        <div className="flex min-h-screen">
          <aside
            className={cn(
              "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-hairline bg-surface-raised md:flex",
              collapsed ? "w-16" : "w-56",
            )}
          >
            <div className="flex min-h-11 items-center justify-between px-3">
              {collapsed ? null : <p className="text-role-body-small font-semibold">WorkGraph</p>}
              <button
                type="button"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control hover:bg-surface-sunken"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                onClick={toggleCollapsed}
              >
                <Menu className="size-4" />
              </button>
            </div>
            <nav aria-label="Primary" className="flex flex-1 flex-col gap-1 px-2">
              {SHELL_DESTINATIONS.map((dest) => {
                const active = shellActive(pathname, dest.href, search)
                const link = (
                  <Link
                    href={dest.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-control px-2 text-role-body-small",
                      active ? "bg-accent-wash font-medium text-accent" : "text-ink hover:bg-surface-sunken",
                    )}
                  >
                    <span className="inline-flex size-6 items-center justify-center text-role-caption">{dest.short.slice(0, 1)}</span>
                    {collapsed ? null : dest.label}
                  </Link>
                )
                if (!collapsed) return <div key={dest.href}>{link}</div>
                return (
                  <Tooltip key={dest.href}>
                    <TooltipTrigger asChild>{link}</TooltipTrigger>
                    <TooltipContent side="right">{dest.label}</TooltipContent>
                  </Tooltip>
                )
              })}
            </nav>
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-nav flex min-h-14 flex-wrap items-center gap-2 border-b border-hairline bg-surface px-3">
              <h1 className="min-w-0 max-w-full flex-1 truncate text-role-subheading">{shellTitle(pathname)}</h1>
              <button
                id="shell-search"
                type="button"
                className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-control border border-hairline px-3 text-role-caption text-ink-muted"
                aria-label="Search"
                onClick={() => setPalette(true)}
              >
                <Search className="size-4" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden text-role-caption sm:inline">⌘K</kbd>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="min-h-11 max-w-48 truncate">
                    {email ? email : "Account"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {userId ? (
                    <>
                      <DropdownMenuItem onSelect={() => router.push("/profile")}>Profile</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => router.push("/profile?view=settings")}>Settings</DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          void signOutClient().then(() => router.push("/"))
                        }}
                      >
                        Sign out
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem onSelect={() => router.push("/login?next=/jobs")}>Sign in</DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </header>
            <div id="main-content" tabIndex={-1} className="min-w-0 flex-1 pb-24 outline-none md:pb-6">{children}</div>
          </div>
        </div>
        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-nav flex border-t border-hairline bg-surface-raised pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {tabs.map((dest) => {
            const active = shellActive(pathname, dest.href, search)
            return (
              <Link
                key={dest.href}
                href={dest.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 flex-1 flex-col items-center justify-center text-role-caption",
                  active ? "border-t-2 border-accent font-semibold text-accent" : "text-ink-muted",
                )}
              >
                {dest.short}
              </Link>
            )
          })}
        </nav>
        <ShellCommandPalette open={palette} onOpenChange={setPalette} />
        {help ? (
          <div
            className="fixed inset-0 z-modal flex items-end justify-center bg-scrim/40 p-4 md:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shell-shortcuts-title"
            onKeyDown={(event) => {
              if (event.key !== "Tab") return
              const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea")]
              const first = focusable[0]
              const last = focusable[focusable.length - 1]
              if (!first || !last) return
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
              }
            }}
          >
            <div className="w-full max-w-md rounded-overlay border border-hairline bg-surface-raised p-4 shadow-overlay">
              <h2 id="shell-shortcuts-title" className="text-role-subheading">Shortcuts</h2>
              <ul className="mt-3 space-y-2 text-role-body-small">
                <li>⌘K or Ctrl K opens search</li>
                <li>/ opens search</li>
                <li>g then j opens jobs</li>
                <li>g then t opens the tracker</li>
                <li>? opens this list</li>
                <li>Escape closes the open layer</li>
              </ul>
              <Button ref={helpCloseRef} className="mt-4 min-h-11" onClick={() => setHelp(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </TooltipProvider>
  )
}

```

### `components/shell/ShellCommandPalette.tsx`

```tsx
"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { readSavedSearches, subscribeSavedSearches } from "@/lib/saved-searches"
import { fuzzyScore, SHELL_DESTINATIONS } from "@/lib/shell-nav"

type Item = { id: string; label: string; hint?: string; href?: string; action?: "help" }

const RECENT_KEY = "wg-shell-recent"

function readRecent(): Item[] {
  if (typeof window === "undefined") return []
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as Item[]
    return Array.isArray(parsed) ? parsed.slice(0, 5) : []
  } catch {
    return []
  }
}

function remember(item: Item) {
  const next = [item, ...readRecent().filter((entry) => entry.id !== item.id)].slice(0, 5)
  localStorage.setItem(RECENT_KEY, JSON.stringify(next))
}

const QUICK: Item[] = [
  { id: "qa-jobs", label: "Search jobs", hint: "Quick action", href: "/jobs" },
  { id: "qa-tracker", label: "Open tracker", hint: "Quick action", href: "/tracker" },
  { id: "qa-alerts", label: "Job alerts", hint: "Quick action", href: "/alerts" },
  { id: "qa-onboarding", label: "Continue onboarding", hint: "Quick action", href: "/onboarding" },
  { id: "qa-help", label: "Keyboard shortcuts", hint: "Quick action", action: "help" },
]

export function ShellCommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [jobs, setJobs] = useState<Item[]>([])
  const [tracker, setTracker] = useState<Item[]>([])
  const [active, setActive] = useState(0)
  const saved = useSyncExternalStore(subscribeSavedSearches, readSavedSearches, () => [])
  const recent = useMemo(() => (open ? readRecent() : []), [open])

  const nav: Item[] = SHELL_DESTINATIONS.map((dest) => ({
    id: dest.href,
    label: dest.label,
    hint: "Go to",
    href: dest.href,
  }))
  const savedItems: Item[] = saved.map((item) => ({
    id: `saved-${item.id}`,
    label: item.name,
    hint: "Saved search",
    href: `/jobs?${item.query}`,
  }))

  const q = query.trim()
  const pool = q
    ? [...nav, ...savedItems, ...QUICK, ...jobs, ...tracker].filter((item) => fuzzyScore(q, `${item.label} ${item.hint ?? ""}`) > 0)
    : [...recent, ...QUICK, ...savedItems, ...nav]
  const items = q
    ? [...pool].sort((a, b) => fuzzyScore(q, `${b.label} ${b.hint ?? ""}`) - fuzzyScore(q, `${a.label} ${a.hint ?? ""}`))
    : pool

  function go(item: Item) {
    remember(item)
    onOpenChange(false)
    setQuery("")
    if (item.action === "help") {
      window.dispatchEvent(new Event("wg-shell-help"))
      return
    }
    if (item.href) router.push(item.href)
  }

  async function search(value: string) {
    setQuery(value)
    setActive(0)
    const needle = value.trim()
    if (needle.length < 2) {
      setJobs([])
      setTracker([])
      return
    }
    const jobRes = await fetch(`/api/jobs?q=${encodeURIComponent(needle)}&page_size=6&rank_profile=0`)
    if (jobRes.ok) {
      const data = (await jobRes.json()) as { jobs?: { id: string; title: string; company: string }[] }
      const rows = data.jobs ?? []
      const companies = new Map<string, Item>()
      for (const job of rows) {
        if (job.company && fuzzyScore(needle, job.company) > 0 && !companies.has(job.company)) {
          companies.set(job.company, {
            id: `co-${job.company}`,
            label: job.company,
            hint: "Company",
            href: `/jobs?company=${encodeURIComponent(job.company)}`,
          })
        }
      }
      setJobs([
        ...rows.map((job) => ({
          id: `job-${job.id}`,
          label: job.title,
          hint: job.company,
          href: `/jobs/${encodeURIComponent(job.id)}`,
        })),
        ...companies.values(),
      ])
    }
    const appRes = await fetch("/api/applications", { credentials: "include" })
    if (appRes.ok) {
      const data = (await appRes.json()) as { applications?: { id: string; role: string; company: string }[] }
      setTracker(
        (data.applications ?? [])
          .filter((row) => fuzzyScore(needle, `${row.role} ${row.company}`) > 0)
          .slice(0, 5)
          .map((row) => ({
            id: `app-${row.id}`,
            label: row.role,
            hint: row.company,
            href: `/tracker?application=${encodeURIComponent(row.id)}`,
          })),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-2 p-3">
        <DialogTitle className="text-role-subheading">Search</DialogTitle>
        <Input
          autoFocus
          aria-label="Search jobs, companies, saved searches, and pages"
          placeholder="Jobs, companies, saved searches, tracker, pages"
          value={query}
          className="min-h-11"
          onChange={(event) => void search(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault()
              setActive((index) => Math.min(index + 1, Math.max(items.length - 1, 0)))
            } else if (event.key === "ArrowUp") {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (event.key === "Enter" && items[active]) {
              event.preventDefault()
              go(items[active])
            }
          }}
        />
        <ul role="listbox" aria-label="Search results" className="max-h-80 overflow-auto">
          {items.length === 0 ? (
            <li className="px-2 py-3 text-role-caption text-ink-subtle">No matches</li>
          ) : (
            items.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-2 text-left ${index === active ? "bg-surface-sunken" : ""}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => go(item)}
                >
                  <span className="text-role-body-small text-ink">{item.label}</span>
                  {item.hint ? <span className="shrink-0 text-role-caption text-ink-subtle">{item.hint}</span> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

```

### `components/layout/SiteHeader.tsx`

```tsx
"use client";

import type { ReactNode } from "react";
import { LandingHeaderProvider, useLandingHeader } from "./LandingHeaderContext";

function HeaderSpacer() {
  const { headerOffset } = useLandingHeader();
  return <div aria-hidden style={{ height: headerOffset }} />;
}

export function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <LandingHeaderProvider>
      <header className="fixed inset-x-0 top-0 z-modal">{children}</header>
      <HeaderSpacer />
    </LandingHeaderProvider>
  );
}

```

### `components/layout/Footer.tsx`

```tsx
"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { SocialLinks } from "@/components/brand/SocialLinks";
import { FOOTER_LINKS, SITE } from "@/lib/constants";
import { CookiePreferencesButton } from "@/components/consent/CookiePreferencesButton";
import { LEGAL_NAV } from "@/lib/legal";
import { displayCount } from "@/lib/social-proof";

function FooterLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-sm text-fg-tertiary transition-colors duration-base hover:text-brand"
    >
      {children}
    </Link>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: readonly { label: string; href: string }[];
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-accent-ink">{title}</h3>
      <ul className="mt-4 space-y-3" role="list">
        {links.map((link) => (
          <li key={link.label}>
            <FooterLink href={link.href}>{link.label}</FooterLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NewsletterStrip({ signups }: { signups: number }) {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const subscribers = displayCount(signups);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    // Ready for newsletter service integration
    console.log("[newsletter] Subscribe:", email.trim());
    setSubmitted(true);
    setEmail("");
  };

  return (
    <div className="bg-brand px-4 py-10 md:px-6 min-[1025px]:px-8">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="font-heading text-xl font-bold text-accent-ink sm:text-2xl">
            Stay ahead. Get the weekly hidden jobs digest.
          </p>
          <p className="mt-2 text-sm text-accent-ink/80">
            No spam. Unsubscribe anytime.{" "}
            {subscribers.showNumber
              ? `${subscribers.display} people have signed up`
              : subscribers.display}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            aria-label="Email address"
            className="flex-1 rounded-lg border-0 bg-surface/95 px-4 py-3 text-sm text-fg-primary outline-none placeholder:text-fg-tertiary focus:ring-2 focus:ring-surface-raised/50"
          />
          <button
            type="submit"
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-surface px-6 py-3 text-sm font-semibold text-brand transition-colors duration-base hover:bg-brand-50"
          >
            {submitted ? "Subscribed!" : "Subscribe"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function Footer({ signups = 0 }: { signups?: number }) {
  return (
    <footer aria-label="Site footer">
      <NewsletterStrip signups={signups} />

      <div className="bg-ink px-4 py-14 md:px-6 min-[1025px]:px-8">
        <div className="mx-auto max-w-[1280px]">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Logo className="[&_span]:text-accent-ink [&_svg_path:first-child]:fill-accent-ink" />
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-fg-tertiary">
                Search the live job index.
              </p>
              <SocialLinks className="mt-6" />
              <p className="mt-6 text-sm text-fg-tertiary">Feedback goes to a person through the contact form.</p>
            </div>

            <FooterColumn title="Product" links={FOOTER_LINKS.product} />
            <FooterColumn title="Resources" links={FOOTER_LINKS.resources} />
            <FooterColumn title="Company" links={FOOTER_LINKS.company} />
          </div>

          <div className="mt-12 border-t border-ink-muted pt-8">
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <p className="text-sm text-fg-tertiary">
                &copy; 2025 {SITE.name}. All rights reserved.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-fg-tertiary">
                {LEGAL_NAV.map((item, index) => (
                  <span key={item.href} className="inline-flex items-center gap-4">
                    {index > 0 ? <span aria-hidden>·</span> : null}
                    <FooterLink href={item.href}>{item.label}</FooterLink>
                  </span>
                ))}
                <span className="inline-flex items-center gap-4">
                  <span aria-hidden>·</span>
                  <CookiePreferencesButton className="hover:no-underline" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

```

### `lib/shell-nav.ts`

```ts
import { messages } from "@/lib/messages"

export type ShellDest = {
  href: string
  label: string
  short: string
  /** Shown in the mobile tab bar. At most five. */
  tab: boolean
}

/**
 * Primary destinations. Profile, insights, prep, and settings keep their existing URLs.
 * Jobs, tracker, and onboarding are new routes inside this shell.
 */
export const SHELL_DESTINATIONS: ShellDest[] = [
  { href: "/jobs", label: messages.shellJobs, short: messages.shellJobs, tab: true },
  { href: "/tracker", label: messages.shellTracker, short: messages.shellTracker, tab: true },
  { href: "/prep-pack", label: messages.shellPrep, short: messages.shellPrep, tab: true },
  { href: "/insights", label: messages.shellInsights, short: messages.shellInsights, tab: true },
  { href: "/profile", label: messages.shellProfile, short: messages.shellProfile, tab: true },
  { href: "/alerts", label: "Alerts", short: "Alerts", tab: false },
  { href: "/profile?view=settings", label: messages.shellSettings, short: messages.shellSettings, tab: false },
]

export function shellTitle(pathname: string): string {
  if (pathname.startsWith("/jobs/")) return messages.shellJob
  if (pathname.startsWith("/jobs")) return messages.shellJobs
  if (pathname.startsWith("/tracker")) return messages.shellTracker
  if (pathname.startsWith("/alerts")) return "Alerts"
  if (pathname.startsWith("/onboarding")) return messages.shellOnboarding
  if (pathname.startsWith("/insights")) return messages.shellInsights
  return messages.shellHome
}

export function shellActive(pathname: string, href: string, search = ""): boolean {
  const params = new URLSearchParams(search)
  if (href.startsWith("/profile?view=settings")) {
    return pathname === "/profile" && params.get("view") === "settings"
  }
  if (href === "/profile") {
    return pathname === "/profile" && params.get("view") !== "settings"
  }
  const path = href.split("?")[0] ?? href
  return pathname === path || pathname.startsWith(`${path}/`)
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

```

