"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { BookOpenCheck, Bookmark, ChevronDown, CircleHelp, FilePenLine, Layers, LayoutGrid, MoreHorizontal, Search, FileSearch, Kanban, NotebookPen, type LucideIcon } from "lucide-react"
import { SkipLink } from "@/components/a11y/SkipLink"
import { ShellCommandPalette } from "@/components/shell/ShellCommandPalette"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { WorkGraphMark } from "@/components/brand/WorkGraphLogo"
import { useTheme } from "@/components/theme/ThemeProvider"
import { signOutClient } from "@/lib/auth/client"
import { readShellScroll, saveShellScroll, shellScrollId } from "@/lib/shell-scroll"
import { shellActive, shellDestinations, shellInitials } from "@/lib/shell-nav"
import { cn } from "@/lib/utils"

const ICONS: Record<string, LucideIcon> = {
  "/home": LayoutGrid,
  "/jobs": Search,
  "/interview-vault": Bookmark,
  "/interview-vault/preparation": BookOpenCheck,
  "/interview-vault/questions": CircleHelp,
  "/profile?view=cover-letters": FilePenLine,
  "/interview-vault/dashboard": Layers,
  "/tracker": Kanban,
  "/profile?view=resume-intelligence": FileSearch,
  "/notes": NotebookPen,
}

const AVATAR = "inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-wash text-role-caption font-semibold text-accent"

export function AppShell({
  userId,
  email,
  name,
  headline,
  showQuestions,
  showPrep = false,
  children,
}: {
  userId: string | null
  email: string | null
  name: string | null
  headline: string | null
  showQuestions: boolean
  showPrep?: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const router = useRouter()
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const [chord, setChord] = useState<"g" | null>(null)
  const helpCloseRef = useRef<HTMLButtonElement>(null)
  const theme = useTheme()
  const destinations = shellDestinations(showQuestions, showPrep)
  const primary = destinations.filter((dest) => dest.group === "primary")
  const account = destinations.filter((dest) => dest.group === "account")
  const tabs = destinations.filter((dest) => dest.tab)
  const more = [...primary.filter((dest) => !dest.tab), ...account]
  const initials = shellInitials(name, email)
  const displayName = name?.trim() || email || "Account"
  // Find jobs has its own search fields, so the top bar offers only the command palette there.
  const compactSearch = pathname === "/jobs"

  const accountItems = (items: typeof destinations) => (
    <>
      {items.map((dest) => (
        <DropdownMenuItem key={dest.href} onSelect={() => router.push(dest.href)}>
          {dest.label}
        </DropdownMenuItem>
      ))}
      <DropdownMenuItem onSelect={theme.toggle}>
        {theme.resolved === "light" ? "Dark mode" : "Light mode"}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => router.push("/#contact")}>Send feedback to a person</DropdownMenuItem>
      {userId ? (
        <DropdownMenuItem onSelect={() => void signOutClient().then(() => router.push("/"))}>Sign out</DropdownMenuItem>
      ) : (
        <DropdownMenuItem onSelect={() => router.push("/login?next=/home")}>Sign in</DropdownMenuItem>
      )}
    </>
  )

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
    <>
      <div data-app-shell className="min-h-screen bg-surface text-ink">
        <SkipLink />
        <div className="flex min-h-screen">
          <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-hairline bg-surface-nav md:flex lg:w-[232px]">
            <Link href="/home" className="mx-3 flex h-[var(--layout-header-height)] items-center gap-2.5 px-2 hover:no-underline">
              <WorkGraphMark className="size-6" />
              <span className="text-base font-semibold tracking-tight text-ink">WorkGraph</span>
            </Link>
            <nav aria-label="Primary" className="mt-2 flex flex-1 flex-col gap-0.5 overflow-y-auto px-3">
              {primary.map((dest) => {
                const active = shellActive(pathname, dest.href, search)
                const Icon = ICONS[dest.href] ?? LayoutGrid
                return (
                  <Link
                    key={dest.href}
                    href={dest.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-9 items-center gap-2.5 rounded-control px-2.5 text-role-body hover:no-underline pointer-coarse:min-h-11",
                      active ? "bg-surface-sunken font-medium text-ink" : "text-ink-muted hover:bg-surface-sunken/60 hover:text-ink",
                    )}
                  >
                    <Icon aria-hidden className={cn("size-4 shrink-0", active && "text-accent")} strokeWidth={1.75} />
                    {dest.label}
                  </Link>
                )
              })}
            </nav>
            <div className="mx-3 border-t border-hairline py-2">
              <DropdownMenu>
                <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-control p-2 text-left hover:bg-surface-sunken">
                  <span className={AVATAR}>{initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-role-body font-semibold text-ink">{displayName}</span>
                    {headline ? <span className="block truncate text-role-caption text-ink-muted">{headline}</span> : null}
                  </span>
                  <ChevronDown aria-hidden className="size-4 shrink-0" />
                </DropdownMenuTrigger>
                <DropdownMenuContent className="max-h-[70vh] overflow-y-auto" side="top" align="start">{accountItems(account)}</DropdownMenuContent>
              </DropdownMenu>
            </div>
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-nav border-b border-hairline bg-surface">
              <div className="mx-auto flex min-h-[var(--layout-header-height)] w-full max-w-[var(--shell-content-max,none)] items-center gap-3 px-[var(--layout-gutter)]">
                <Link href="/home" aria-label="WorkGraph home" className="shrink-0 md:hidden">
                  <WorkGraphMark className="size-7" />
                </Link>
                <button
                  id="shell-search"
                  type="button"
                  aria-label={compactSearch ? "Search everything" : undefined}
                  className={cn(
                    "wg-touch-target inline-flex h-9 items-center gap-2.5 rounded-control border border-hairline bg-surface-nav px-3 text-left text-role-body text-ink-subtle hover:border-field-border",
                    compactSearch ? "ml-auto shrink-0" : "w-full min-w-0 max-w-md",
                  )}
                  onClick={() => setPalette(true)}
                >
                  <Search aria-hidden className="size-4 shrink-0" />
                  {compactSearch ? (
                    <span aria-hidden className="hidden text-role-caption md:inline">Ctrl K</span>
                  ) : (
                    <span className="truncate">Search jobs, companies, or skills</span>
                  )}
                </button>
                {userId ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger aria-label="Account menu" className={cn(AVATAR, "wg-touch-target relative", !compactSearch && "ml-auto")}>{initials}</DropdownMenuTrigger>
                    <DropdownMenuContent className="max-h-[70vh] overflow-y-auto" align="end">{accountItems(account)}</DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Button asChild size="sm" className={cn("shrink-0", !compactSearch && "ml-auto")}>
                    <Link href="/login?next=/home">Sign in</Link>
                  </Button>
                )}
              </div>
            </header>
            <div id="main-content" tabIndex={-1} className="min-w-0 flex-1 pb-24 outline-none md:pb-6">
              {children}
            </div>
          </div>
        </div>
        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-nav flex border-t border-hairline bg-surface-raised pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {tabs.map((dest) => {
            const active = shellActive(pathname, dest.href, search)
            const Icon = ICONS[dest.href] ?? LayoutGrid
            return (
              <Link
                key={dest.href}
                href={dest.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-role-caption hover:no-underline",
                  active ? "font-semibold text-accent" : "text-ink-muted",
                )}
              >
                <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                {dest.short}
              </Link>
            )
          })}
          <DropdownMenu>
            <DropdownMenuTrigger className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-role-caption text-ink-muted">
              <MoreHorizontal aria-hidden className="size-5" />
              More
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-[70vh] overflow-y-auto" side="top" align="end">{accountItems(more)}</DropdownMenuContent>
          </DropdownMenu>
        </nav>
        <ShellCommandPalette open={palette} onOpenChange={setPalette} showQuestions={showQuestions} showPrep={showPrep} />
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
    </>
  )
}
