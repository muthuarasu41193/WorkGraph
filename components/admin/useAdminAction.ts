"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

export type ActionFeedback = { kind: "idle" } | { kind: "ok"; message: string } | { kind: "error"; message: string };

/** Sends one admin write to a server route, then refreshes the page data. */
export function useAdminAction(url: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<ActionFeedback>({ kind: "idle" });

  const submit = useCallback(
    async (body: Record<string, unknown>, successMessage: string): Promise<boolean> => {
      setBusy(true);
      setFeedback({ kind: "idle" });
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
        if (response.ok && json?.ok) {
          setFeedback({ kind: "ok", message: successMessage });
          router.refresh();
          return true;
        }
        setFeedback({ kind: "error", message: json?.error ?? "That did not work." });
        return false;
      } catch {
        setFeedback({ kind: "error", message: "Network problem. Nothing was changed." });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [router, url],
  );

  return { submit, busy, feedback };
}
