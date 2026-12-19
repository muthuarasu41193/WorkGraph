"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

/** Uses one unlock, then the server page renders the text. */
export function UnlockButton({ questionId, label }: { questionId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();

  async function unlock() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/questions/${questionId}`, { method: "POST" });
      const json = (await response.json().catch(() => null)) as { ok?: boolean; state?: string; error?: string } | null;
      // "limit" also refreshes: the page then explains it.
      if (json?.ok || json?.state === "limit") startTransition(() => router.refresh());
      else setError(json?.error ?? "Could not open this question. Try again shortly.");
    } catch {
      setError("Network problem. Nothing was used.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" onClick={unlock} disabled={busy || refreshing}>
        {busy || refreshing ? "Opening..." : label}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
