/**
 * Reads the plan catalog. Tables missing: the built-in values (legacy mode). A real read
 * failure: the last good copy if there is one, otherwise "error" (callers deny).
 * A short cache keeps every feature check from reading the tables.
 */
import type { Read } from "@/lib/access/db";

import { fallbackCatalog } from "./fallback";
import { supabasePlanStore, type PlanStore } from "./store";
import type { Catalog } from "./types";

export const CATALOG_TTL_MS = 30_000;

export type CatalogReader = {
  read(): Promise<Read<Catalog>>;
  invalidate(): void;
};

export function createCatalogReader(options: {
  store: PlanStore;
  ttlMs?: number;
  now?: () => number;
}): CatalogReader {
  const ttl = options.ttlMs ?? CATALOG_TTL_MS;
  const now = options.now ?? Date.now;
  let cached: { at: number; catalog: Catalog } | null = null;

  return {
    invalidate() {
      cached = null;
    },
    async read() {
      if (cached && now() - cached.at < ttl) return { kind: "ok", value: cached.catalog };
      let result: Awaited<ReturnType<PlanStore["readTables"]>>;
      try {
        result = await options.store.readTables();
      } catch {
        result = { kind: "error" };
      }
      if (result.kind === "error") {
        return cached ? { kind: "ok", value: cached.catalog } : { kind: "error" };
      }
      const catalog: Catalog =
        result.kind === "missing" ? fallbackCatalog() : { source: "database", ...result.value };
      cached = { at: now(), catalog };
      return { kind: "ok", value: catalog };
    },
  };
}

export const catalogReader = createCatalogReader({ store: supabasePlanStore });

export const readCatalog = (): Promise<Read<Catalog>> => catalogReader.read();
export const invalidateCatalog = (): void => catalogReader.invalidate();
