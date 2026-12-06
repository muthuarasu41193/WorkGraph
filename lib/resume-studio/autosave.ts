import type { ResumeDocument } from "./schema";

export type AutosaveStatus = "saved" | "saving" | "unsaved" | "conflict" | "error";
export type SaveOutcome = { ok: true; version: number } | { ok: false; reason: "stale" | "error" };

export type AutosaverInput = {
  /** The version the document was loaded at. Each successful save returns the next one. */
  version: number;
  save: (doc: ResumeDocument, expectedVersion: number) => Promise<SaveOutcome>;
  delayMs?: number;
  /** Called once each time the status changes. */
  onStatus?: (status: AutosaveStatus) => void;
};

export type Autosaver = {
  schedule(doc: ResumeDocument): void;
  flush(): Promise<void>;
  status(): AutosaveStatus;
};

const DEFAULT_DELAY_MS = 800;

/**
 * Debounced, one-at-a-time saving. Pure, no React. The newest document always wins,
 * a stale version stops saving for good (the person must reload), and a failed save keeps
 * the edit and tries again on the next change.
 */
export function createAutosaver({ version: initialVersion, save, delayMs = DEFAULT_DELAY_MS, onStatus }: AutosaverInput): Autosaver {
  let version = initialVersion;
  let status: AutosaveStatus = "saved";
  let pending: ResumeDocument | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let draining: Promise<void> | null = null;

  const setStatus = (next: AutosaveStatus) => {
    if (next === status) return;
    status = next;
    onStatus?.(next);
  };

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  async function attempt(doc: ResumeDocument): Promise<SaveOutcome> {
    try {
      return await save(doc, version);
    } catch {
      return { ok: false, reason: "error" };
    }
  }

  async function drain(): Promise<void> {
    while (pending && status !== "conflict") {
      const doc = pending;
      pending = null;
      setStatus("saving");
      const outcome = await attempt(doc);
      if (outcome.ok) {
        version = outcome.version;
        setStatus(pending ? "unsaved" : "saved");
      } else if (outcome.reason === "stale") {
        pending = null;
        setStatus("conflict");
      } else {
        pending = pending ?? doc;
        setStatus("error");
        return;
      }
    }
  }

  function start(): Promise<void> {
    if (!draining) {
      draining = drain().finally(() => {
        draining = null;
      });
    }
    return draining;
  }

  return {
    schedule(doc) {
      if (status === "conflict") return;
      pending = doc;
      if (status !== "saving") setStatus("unsaved");
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        void start();
      }, delayMs);
    },
    async flush() {
      clearTimer();
      await start();
    },
    status: () => status,
  };
}
