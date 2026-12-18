import { z } from "zod";

export const NOTE_TITLE_MAX = 200;
export const NOTE_BODY_MAX = 5000;
export const NOTES_PER_USER_MAX = 200;

const title = z.string().trim().min(1, "Write something first.").max(NOTE_TITLE_MAX);
const body = z.string().max(NOTE_BODY_MAX);
const dueOn = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-05-01.").nullable();
const kind = z.enum(["note", "todo"]);

export const noteCreateSchema = z
  .object({ title, kind: kind.default("note"), body: body.default(""), due_on: dueOn.default(null) })
  .strict();

export const noteUpdateSchema = z
  .object({ title, body, due_on: dueOn, done: z.boolean() })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Nothing to change.");

export const noteIdSchema = z.string().uuid("Note id is not valid.");

export type NoteCreate = z.infer<typeof noteCreateSchema>;
export type NoteUpdate = z.infer<typeof noteUpdateSchema>;

export type Note = {
  id: string;
  kind: "note" | "todo";
  title: string;
  body: string;
  done: boolean;
  due_on: string | null;
  updated_at: string;
};
