"use client";

import { Bookmark, ThumbsUp } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { toast } from "@/hooks/use-toast";
import type { ReactionKind } from "@/lib/vault/reactions";
import { cn } from "@/lib/utils";

/** Bookmark or "helpful" toggle for one guide. */
export function ReactionButton({
  kind,
  experienceId,
  initialOn = false,
  initialCount = 0,
  signedIn,
}: {
  kind: ReactionKind;
  experienceId: string;
  initialOn?: boolean;
  initialCount?: number;
  signedIn: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [on, setOn] = useState(initialOn);
  const [busy, setBusy] = useState(false);
  const count = initialCount + (on === initialOn ? 0 : on ? 1 : -1);
  const Icon = kind === "bookmark" ? Bookmark : ThumbsUp;
  const label = kind === "bookmark" ? (on ? "Remove bookmark" : "Bookmark") : "Helpful";

  async function toggle() {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    const next = !on;
    setOn(next);
    setBusy(true);
    try {
      const res = await fetch(`/api/vault/experiences/${experienceId}/reactions`, {
        method: next ? "PUT" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error);
    } catch (error) {
      setOn(!next);
      toast({ title: "Not saved", description: error instanceof Error ? error.message : "Try again.", variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={on}
      aria-label={kind === "bookmark" ? label : `Mark as helpful${count > 0 ? `, ${count} so far` : ""}`}
      className={cn(
        "inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-control px-2 text-role-body hover:bg-surface-sunken",
        on ? "text-accent" : "text-ink",
      )}
    >
      <Icon aria-hidden className={cn("size-[18px]", on && "fill-current")} strokeWidth={1.75} />
      {kind === "helpful" ? <span className="tabular-nums">{count > 0 ? `${count} helpful` : "Helpful"}</span> : null}
    </button>
  );
}
