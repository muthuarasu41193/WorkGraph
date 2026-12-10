"use client";

import { Bookmark } from "lucide-react";
import { useState } from "react";

import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export function JobSaveButton({ jobId, title, initialSaved = false }: { jobId: string; title: string; initialSaved?: boolean }) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const next = !saved;
    setSaved(next);
    setBusy(true);
    try {
      const res = await fetch("/api/saved-jobs", {
        method: next ? "PUT" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error);
    } catch (error) {
      setSaved(!next);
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
      aria-pressed={saved}
      aria-label={`${saved ? "Remove" : "Save"} ${title}`}
      className={cn(
        "relative z-sticky inline-flex size-10 shrink-0 items-center justify-center rounded-control hover:bg-surface-sunken",
        saved ? "text-accent" : "text-ink",
      )}
    >
      <Bookmark aria-hidden className={cn("size-[18px]", saved && "fill-current")} strokeWidth={1.75} />
    </button>
  );
}
