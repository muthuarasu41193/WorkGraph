"use client";

import { useCallback, useEffect, useState } from "react";
import type { Note, NoteCreate, NoteUpdate } from "@/lib/notes/schema";

const STORAGE_KEY = "wg-workspace-notes";
const SAVE_FAILED = "That change could not be saved. Please try again.";

export type NotesStorage = "account" | "device";

function readDevice(): Note[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as Note[]) : [];
  } catch {
    return [];
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<{ status: number; data?: T; error?: string }> {
  const res = await fetch(url, { credentials: "include", headers: { "Content-Type": "application/json" }, ...init });
  const body = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
  return { status: res.status, data: body.data, error: body.error };
}

/** Notes saved to the account, or to this browser while account storage is unavailable. */
export function useNotes() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [storage, setStorage] = useState<NotesStorage>("account");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    request<Note[]>("/api/notes", { signal: controller.signal })
      .then((res) => {
        if (res.status === 503 && res.error === "unavailable") {
          setStorage("device");
          setNotes(readDevice());
        } else if (res.data) setNotes(res.data);
        else setError("Your notes could not be loaded. You can try the page again.");
        setIsLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError("Your notes could not be loaded. You can try the page again.");
        setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const saveDevice = useCallback((next: Note[]) => {
    setNotes(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      setError(SAVE_FAILED);
    }
  }, []);

  const add = useCallback(
    async (input: Pick<NoteCreate, "title" | "kind" | "due_on">): Promise<boolean> => {
      setError(null);
      if (storage === "device") {
        const note: Note = { id: crypto.randomUUID(), body: "", done: false, updated_at: new Date().toISOString(), ...input };
        saveDevice([note, ...notes]);
        return true;
      }
      const res = await request<Note>("/api/notes", { method: "POST", body: JSON.stringify(input) }).catch(() => null);
      if (!res?.data) {
        setError(res?.error ?? SAVE_FAILED);
        return false;
      }
      const created = res.data;
      setNotes((current) => [created, ...current]);
      return true;
    },
    [notes, saveDevice, storage],
  );

  const update = useCallback(
    async (id: string, patch: NoteUpdate) => {
      setError(null);
      const next = notes.map((note) => (note.id === id ? { ...note, ...patch } : note));
      if (storage === "device") return saveDevice(next);
      setNotes(next);
      const res = await request<Note>(`/api/notes/${id}`, { method: "PATCH", body: JSON.stringify(patch) }).catch(() => null);
      if (!res?.data) {
        setNotes(notes);
        setError(SAVE_FAILED);
      }
    },
    [notes, saveDevice, storage],
  );

  const remove = useCallback(
    async (id: string) => {
      setError(null);
      const next = notes.filter((note) => note.id !== id);
      if (storage === "device") return saveDevice(next);
      setNotes(next);
      const res = await request<null>(`/api/notes/${id}`, { method: "DELETE" }).catch(() => null);
      if (res?.status !== 200) {
        setNotes(notes);
        setError(SAVE_FAILED);
      }
    },
    [notes, saveDevice, storage],
  );

  return { notes, storage, isLoading, error, add, update, remove };
}
