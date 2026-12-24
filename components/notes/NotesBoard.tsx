"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, type Note } from "@/lib/notes/schema";
import { useNotes } from "./use-notes";

const FIELD = "min-h-11 rounded-control border border-hairline bg-surface-raised px-3 text-role-body text-ink";
const COMPACT_LIMIT = 4;

type Actions = Pick<ReturnType<typeof useNotes>, "update" | "remove">;

function TodoRow({ note, update, remove }: { note: Note } & Actions) {
  return (
    <li className="flex items-center gap-3 border-b border-hairline px-4 py-1 last:border-b-0">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={note.done} onChange={(event) => void update(note.id, { done: event.target.checked })} />
        <span className={note.done ? "text-role-body text-ink-muted line-through" : "text-role-body text-ink"}>{note.title}</span>
      </label>
      {note.due_on ? <span className="shrink-0 text-role-caption text-ink-muted">Due {note.due_on}</span> : null}
      <button type="button" aria-label={`Delete ${note.title}`} className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-surface-sunken" onClick={() => void remove(note.id)}>
        <Trash2 aria-hidden className="size-4" />
      </button>
    </li>
  );
}

function NoteCard({ note, update, remove }: { note: Note } & Actions) {
  return (
    <li className="flex flex-col gap-2 rounded-card border border-hairline bg-surface-raised p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-role-card-title">{note.title}</h3>
        <button type="button" aria-label={`Delete ${note.title}`} className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-surface-sunken" onClick={() => void remove(note.id)}>
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
      <textarea
        aria-label={`Details for ${note.title}`}
        className={`${FIELD} min-h-28 py-2`}
        maxLength={NOTE_BODY_MAX}
        defaultValue={note.body}
        placeholder="Questions asked, what to revise, who you spoke to"
        onBlur={(event) => {
          if (event.target.value !== note.body) void update(note.id, { body: event.target.value });
        }}
      />
    </li>
  );
}

/** To-dos and notes. `compact` is the home page panel: open to-dos and a quick add. */
export function NotesBoard({ compact = false }: { compact?: boolean }) {
  const { notes, storage, isLoading, error, add, update, remove } = useNotes();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Note["kind"]>("todo");
  const [dueOn, setDueOn] = useState("");

  const todos = notes.filter((note) => note.kind === "todo");
  const sorted = [...todos].sort((a, b) => Number(a.done) - Number(b.done));
  const shown = compact ? todos.filter((note) => !note.done).slice(0, COMPACT_LIMIT) : sorted;
  const pages = notes.filter((note) => note.kind === "note");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    const saved = await add({ title: title.trim(), kind: compact ? "todo" : kind, due_on: dueOn || null });
    if (saved) {
      setTitle("");
      setDueOn("");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className={compact ? "flex flex-wrap gap-2" : "flex flex-col gap-2 sm:flex-row sm:flex-wrap"}>
        {compact ? null : (
          <select aria-label="Type" className={FIELD} value={kind} onChange={(event) => setKind(event.target.value as Note["kind"])}>
            <option value="todo">To-do</option>
            <option value="note">Note</option>
          </select>
        )}
        <input aria-label={kind === "note" && !compact ? "Note title" : "New to-do"} className={`${FIELD} flex-1 ${compact ? "min-w-0" : "sm:min-w-56"}`} maxLength={NOTE_TITLE_MAX} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add something to do" />
        {compact ? null : <input type="date" aria-label="Due date" className={FIELD} value={dueOn} onChange={(event) => setDueOn(event.target.value)} />}
        <Button type="submit" disabled={!title.trim()}>Add</Button>
      </form>

      {error ? <p role="alert" className="text-role-body-small text-ink">{error}</p> : null}
      {storage === "device" ? <p className="text-role-caption text-ink-muted">Saved on this device only for now.</p> : null}

      {isLoading ? (
        <p className="text-role-body text-ink-muted">Loading your list…</p>
      ) : (
        <>
          {shown.length ? (
            <ul className="overflow-hidden rounded-card border border-hairline bg-surface-raised">
              {shown.map((note) => (
                <TodoRow key={note.id} note={note} update={update} remove={remove} />
              ))}
            </ul>
          ) : (
            <p className="rounded-card border border-hairline bg-surface-raised px-4 py-4 text-role-body text-ink-muted">
              Nothing to do yet. Add your next step, such as revising for a round or sending a follow-up.
            </p>
          )}
          {compact ? (
            <Link href="/notes" className="inline-flex min-h-11 items-center self-start text-role-body font-medium text-accent">All notes and to-dos</Link>
          ) : (
            <section aria-labelledby="notes-heading">
              <h2 id="notes-heading" className="text-role-subheading">Notes</h2>
              {pages.length ? (
                <ul className="mt-3 grid gap-3 md:grid-cols-2">
                  {pages.map((note) => (
                    <NoteCard key={note.id} note={note} update={update} remove={remove} />
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-role-body text-ink-muted">Keep interview questions and company research here.</p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
