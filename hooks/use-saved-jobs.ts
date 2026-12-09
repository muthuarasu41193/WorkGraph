"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/hooks/use-toast";
import {
  deleteSavedJob,
  fetchSavedJobIds,
  migrateLegacySavedJobs,
  postLegacyImport,
  putSavedJob,
} from "@/lib/saved-jobs/client";

const NONE: ReadonlySet<string> = new Set();

type Loaded = { userId: string; ids: Set<string> };

/**
 * The signed-in user's saved jobs, kept on the server. On first use in a browser it moves the old
 * browser-only list across once. `toggle` updates the screen first and puts it back if the server says no.
 */
export function useSavedJobs(userId: string | null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const mine = userId !== null && loaded?.userId === userId ? loaded : null;
  const savedIds: ReadonlySet<string> = mine?.ids ?? NONE;
  const ready = userId === null || mine !== null;

  const latest = useRef(savedIds);
  useEffect(() => {
    latest.current = savedIds;
  }, [savedIds]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      await migrateLegacySavedJobs({ userId, storage: window.localStorage, post: postLegacyImport });
      const ids = await fetchSavedJobIds();
      // A failed read still ends the loading state; the list stays empty rather than guessing.
      if (!cancelled) setLoaded({ userId, ids: new Set(ids ?? []) });
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const set = useCallback(
    (jobId: string, saved: boolean) => {
      if (!userId) return;
      setLoaded((current) => {
        const ids = new Set(current?.userId === userId ? current.ids : []);
        if (saved) ids.add(jobId);
        else ids.delete(jobId);
        return { userId, ids };
      });
    },
    [userId],
  );

  /** Resolves to whether the job is saved afterwards. */
  const toggle = useCallback(
    async (jobId: string): Promise<boolean> => {
      const wasSaved = latest.current.has(jobId);
      set(jobId, !wasSaved);
      const outcome = wasSaved ? await deleteSavedJob(jobId) : await putSavedJob(jobId);
      if (outcome === "saved" || outcome === "removed") return !wasSaved;
      set(jobId, wasSaved);
      toast({
        title:
          outcome === "tracked"
            ? "This job is in your tracker. Remove it from there."
            : "Could not update your saved jobs. Try again.",
        variant: outcome === "tracked" ? "default" : "error",
      });
      return wasSaved;
    },
    [set],
  );

  return { savedIds, toggle, ready };
}
