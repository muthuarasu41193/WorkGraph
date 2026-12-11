export type SavedSearch = {
  id: string
  name: string
  /** Query string for /jobs, without the leading question mark. */
  query: string
}

const KEY = "wg-saved-searches"

const NONE: SavedSearch[] = []

let cachedRaw: string | null = null
let cached: SavedSearch[] = NONE

function parse(raw: string): SavedSearch[] {
  try {
    const parsed = JSON.parse(raw) as SavedSearch[]
    if (!Array.isArray(parsed)) return NONE
    return parsed
      .filter((item) => item && typeof item.name === "string" && typeof item.query === "string" && typeof item.id === "string")
      .slice(0, 20)
  } catch {
    return NONE
  }
}

/** Gives the same array until the stored text changes, as useSyncExternalStore requires. */
export function readSavedSearches(): SavedSearch[] {
  if (typeof window === "undefined") return NONE
  const raw = localStorage.getItem(KEY) ?? "[]"
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = parse(raw)
  }
  return cached
}

export function writeSavedSearches(items: SavedSearch[]): void {
  localStorage.setItem(KEY, JSON.stringify(items.slice(0, 20)))
  window.dispatchEvent(new Event("wg-saved-searches"))
}

export function subscribeSavedSearches(onStoreChange: () => void): () => void {
  window.addEventListener("wg-saved-searches", onStoreChange)
  window.addEventListener("storage", onStoreChange)
  return () => {
    window.removeEventListener("wg-saved-searches", onStoreChange)
    window.removeEventListener("storage", onStoreChange)
  }
}
