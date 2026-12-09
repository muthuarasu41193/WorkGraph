import { parseSavedJobIds } from "../validation/saved-jobs";

/** The key the browser-only list used before saved jobs moved to the server. */
export function legacySavedJobsKey(userId: string): string {
  return `wg-saved-catalog-jobs:${userId}`;
}

/** Set once the old list has been dealt with on this browser. */
export function migratedMarkerKey(userId: string): string {
  return `wg-saved-migrated:${userId}`;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type MigrateResult = "migrated" | "nothing" | "already" | "failed";

function readLegacyIds(storage: StorageLike, userId: string): string[] {
  try {
    const raw = storage.getItem(legacySavedJobsKey(userId));
    return raw ? parseSavedJobIds(JSON.parse(raw) as unknown) : [];
  } catch {
    return [];
  }
}

function setMarker(storage: StorageLike, userId: string) {
  try {
    storage.setItem(migratedMarkerKey(userId), "1");
  } catch {
    /* private mode: the server import is safe to repeat */
  }
}

/**
 * Moves the list this browser saved before saved jobs lived on the server. It posts once, then marks
 * the browser done and clears the old key. A failed post leaves everything as it was so the next
 * visit tries again. The server import never duplicates a job, so a second tab or device is harmless.
 */
export async function migrateLegacySavedJobs(deps: {
  userId: string;
  storage: StorageLike;
  post: (jobIds: string[]) => Promise<{ ok: boolean }>;
}): Promise<MigrateResult> {
  const { userId, storage, post } = deps;
  try {
    if (storage.getItem(migratedMarkerKey(userId))) return "already";
  } catch {
    return "failed";
  }

  const ids = readLegacyIds(storage, userId);
  if (ids.length === 0) {
    setMarker(storage, userId);
    return "nothing";
  }

  try {
    const result = await post(ids);
    if (!result.ok) return "failed";
  } catch {
    return "failed";
  }
  setMarker(storage, userId);
  try {
    storage.removeItem(legacySavedJobsKey(userId));
  } catch {
    /* the marker already stops a second import */
  }
  return "migrated";
}

const JSON_HEADERS = { "Content-Type": "application/json" };

export async function postLegacyImport(jobIds: string[]): Promise<{ ok: boolean }> {
  const res = await fetch("/api/saved-jobs/import", {
    method: "POST",
    credentials: "include",
    headers: JSON_HEADERS,
    body: JSON.stringify({ jobIds: jobIds.slice(0, 200) }),
  });
  return { ok: res.ok };
}

export async function fetchSavedJobIds(): Promise<string[] | null> {
  try {
    const res = await fetch("/api/saved-jobs", { credentials: "include", cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { jobIds?: unknown };
    return parseSavedJobIds(data.jobIds);
  } catch {
    return null;
  }
}

export type SaveOutcome = "saved" | "removed" | "tracked" | "failed";

export async function putSavedJob(jobId: string): Promise<SaveOutcome> {
  try {
    const res = await fetch("/api/saved-jobs", {
      method: "PUT",
      credentials: "include",
      headers: JSON_HEADERS,
      body: JSON.stringify({ jobId }),
    });
    return res.ok ? "saved" : "failed";
  } catch {
    return "failed";
  }
}

/** "tracked" means the job is already past the saved stage, so it stays in the tracker. */
export async function deleteSavedJob(jobId: string): Promise<SaveOutcome> {
  try {
    const res = await fetch("/api/saved-jobs", {
      method: "DELETE",
      credentials: "include",
      headers: JSON_HEADERS,
      body: JSON.stringify({ jobId }),
    });
    if (!res.ok) return "failed";
    const data = (await res.json()) as { removed?: boolean };
    return data.removed ? "removed" : "tracked";
  } catch {
    return "failed";
  }
}
