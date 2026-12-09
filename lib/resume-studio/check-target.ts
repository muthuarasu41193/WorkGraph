import { handleEnsureBase, handleGetDocument, type SeedSources } from "./handlers";
import type { ResumeDocumentStore, StoredResumeDocument } from "./store";

export type CheckTarget =
  | { kind: "ok"; document: StoredResumeDocument }
  | { kind: "not_found" }
  | { kind: "unavailable" };

/**
 * The document the file check page shows: the base resume when no id is given, otherwise that id.
 * It reuses the existing handlers, so the session user scopes every read and another user's id is "not found".
 */
export async function loadDocumentToCheck(input: {
  userId: string | null;
  store: ResumeDocumentStore | null;
  loadSeedSources: (userId: string) => Promise<SeedSources>;
  doc: string | undefined;
}): Promise<CheckTarget> {
  const { userId, store, loadSeedSources, doc } = input;
  const result =
    doc === undefined
      ? await handleEnsureBase({ userId, store, loadSeedSources })
      : await handleGetDocument({ userId, store, id: doc });
  if (result.status === 404) return { kind: "not_found" };
  if (result.status !== 200) return { kind: "unavailable" };
  return { kind: "ok", document: result.body.document as StoredResumeDocument };
}
