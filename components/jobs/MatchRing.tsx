import { matchBand, type MatchTone } from "@/lib/jobs-search/match"
import { cn } from "@/lib/utils"

const TONES: Record<MatchTone, string> = { strong: "text-positive", some: "text-accent", little: "text-ink-subtle" }

/** How much of the viewer's profile the posting overlaps, as a ring with its words underneath. */
export function MatchRing({ percent, size = "md" }: { percent: number; size?: "md" | "lg" }) {
  const { tone, label } = matchBand(percent)
  return (
    <span className="flex w-16 shrink-0 flex-col items-center gap-1 text-center" role="img" aria-label={`${percent}% match, ${label.toLowerCase()} with your profile`}>
      <span className={cn("relative inline-flex items-center justify-center", size === "lg" ? "size-16" : "size-12")} aria-hidden>
        <svg viewBox="0 0 36 36" className="size-full -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" className="text-hairline" />
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray={`${percent} 100`} className={TONES[tone]} />
        </svg>
        <span className="absolute text-role-caption font-semibold text-ink tabular-nums">{percent}%</span>
      </span>
      <span className="text-role-caption leading-tight text-ink-muted" aria-hidden>{label}</span>
    </span>
  )
}
