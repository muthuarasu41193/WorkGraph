"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Check, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import {
  EMPTY_PREP_STATE,
  PREP_NOTE_MAX,
  revertPrep,
  type PrepInput,
  type PrepState,
  type PrepStatus,
  type PrepTarget,
} from "@/lib/vault/prep";

type Change = Pick<PrepInput, "bookmarked" | "status" | "note" | "seen">;

async function send(target: PrepTarget, change: Change): Promise<string | null> {
  try {
    const response = await fetch("/api/vault/prep", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...target, ...change }),
      keepalive: true,
    });
    if (response.ok) return null;
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    return body?.error ?? "Could not save that. Please try again.";
  } catch {
    return "Could not save that. Check your connection and try again.";
  }
}

/**
 * Bookmark, done, revise and a private note for one question. Inside a folded question,
 * opening it records where the person got to; a link to the question unfolds it.
 */
export function PrepControls({ target, initial }: { target: PrepTarget; initial?: PrepState }) {
  const [state, setState] = useState<PrepState>(initial ?? EMPTY_PREP_STATE);
  const [draft, setDraft] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const noteId = useId();
  const { kind, questionId, experienceId } = target;

  useEffect(() => {
    const folded = root.current?.closest("details") ?? null;
    const where = (kind === "guide" ? { kind, questionId, experienceId } : { kind, questionId }) as PrepTarget;
    let sent = false;
    const seen = () => {
      if (sent || (folded && !folded.open)) return;
      sent = true;
      // Only where the person got to; nothing on screen depends on it.
      void send(where, { seen: true });
    };
    const reveal = () => {
      if (!folded || window.location.hash !== `#${questionId}`) return;
      folded.open = true;
      folded.scrollIntoView();
    };
    if (folded) folded.addEventListener("toggle", seen);
    else seen();
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => {
      folded?.removeEventListener("toggle", seen);
      window.removeEventListener("hashchange", reveal);
    };
  }, [kind, questionId, experienceId]);

  async function change(next: Partial<PrepState>, payload: Change): Promise<boolean> {
    const before = state;
    setState((current) => ({ ...current, ...next }));
    setError("");
    const problem = await send(target, payload);
    if (problem) {
      setState((current) => revertPrep(current, before, next));
      setError(problem);
    }
    return !problem;
  }

  const mark = (status: PrepStatus) => {
    const value = state.status === status ? null : status;
    void change({ status: value }, { status: value });
  };

  async function saveNote() {
    setNoteSaved(false);
    if (await change({ note: draft.trim() }, { note: draft })) setNoteSaved(true);
  }

  const toggles = [
    {
      id: "bookmark",
      label: state.bookmarked ? "Bookmarked" : "Bookmark",
      on: state.bookmarked,
      icon: Bookmark,
      click: () => void change({ bookmarked: !state.bookmarked }, { bookmarked: !state.bookmarked }),
    },
    { id: "done", label: "Done", on: state.status === "done", icon: Check, click: () => mark("done") },
    { id: "revise", label: "Revise", on: state.status === "revise", icon: RotateCcw, click: () => mark("revise") },
  ];

  return (
    <div
      ref={root}
      data-prep-status={state.status ?? ""}
      data-prep-bookmarked={state.bookmarked || undefined}
      className="space-y-2"
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Your preparation">
        {toggles.map(({ id, label, on, icon: Icon, click }) => (
          <Button
            key={id}
            type="button"
            variant={on ? "secondary" : "outline"}
            aria-pressed={on}
            onClick={click}
            className="min-h-11 gap-1.5"
          >
            <Icon className={cn("size-4", on && "text-accent")} aria-hidden />
            {label}
          </Button>
        ))}
      </div>
      <details>
        <summary
          className={cn("flex min-h-11 cursor-pointer items-center text-role-caption font-medium text-accent", FOCUS_RING)}
        >
          {state.note ? "Your private note" : "Add a private note"}
        </summary>
        <div className="space-y-2">
          <label htmlFor={noteId} className="block text-role-caption text-ink-muted">
            Only you can see this.
          </label>
          <Textarea
            id={noteId}
            value={draft}
            maxLength={PREP_NOTE_MAX}
            rows={4}
            onChange={(event) => {
              setDraft(event.target.value);
              setNoteSaved(false);
            }}
          />
          <div className="flex items-center gap-3">
            <Button type="button" variant="secondary" className="min-h-11" onClick={() => void saveNote()}>
              Save note
            </Button>
            <span role="status" className="text-role-caption text-ink-muted">
              {noteSaved ? "Saved" : ""}
            </span>
          </div>
        </div>
      </details>
      {error ? (
        <p role="alert" className="text-role-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Takes every mark off a question the person can no longer open. Removing needs no access. */
export function RemovePrepButton({ target }: { target: PrepTarget }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    const problem = await send(target, { bookmarked: false, status: null, note: "" });
    setError(problem ?? "");
    setBusy(false);
    if (!problem) router.refresh();
  }

  return (
    <div className="px-5 pb-3">
      <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void remove()}>
        Remove
      </Button>
      {error ? (
        <p role="alert" className="text-role-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
