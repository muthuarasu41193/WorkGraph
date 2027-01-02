import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";

type Handler = (event: { waitUntil: (work: Promise<unknown>) => void }) => void;

function loadWorker(cacheNames: string[]) {
  const names = new Set(cacheNames);
  const handlers: Record<string, Handler> = {};
  let hasSkippedWaiting = false;
  const caches = {
    keys: async () => [...names],
    delete: async (name: string) => names.delete(name),
    open: async (name: string) => {
      names.add(name);
      return { addAll: async () => {} };
    },
  };
  const self = {
    addEventListener: (type: string, handler: Handler) => {
      handlers[type] = handler;
    },
    skipWaiting: async () => {
      hasSkippedWaiting = true;
    },
    clients: { claim: async () => {} },
  };
  runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), {
    self,
    caches,
  });

  async function dispatch(type: string) {
    const pending: Promise<unknown>[] = [];
    handlers[type]({ waitUntil: (work) => pending.push(work) });
    await Promise.all(pending);
  }

  return { dispatch, names, hasSkippedWaiting: () => hasSkippedWaiting };
}

describe("service worker update", () => {
  it("drops the cache that holds the old logo files", async () => {
    const worker = loadWorker(["wg-shell-v1", "unrelated-cache"]);
    await worker.dispatch("install");
    await worker.dispatch("activate");

    assert.deepEqual([...worker.names].sort(), ["unrelated-cache", "wg-shell-v3"]);
  });

  it("never saves the homepage, which shows a signed-in seller's earnings", () => {
    const source = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    assert.doesNotMatch(source, /["']\/["']/);
  });

  it("takes over without waiting for open tabs to close", async () => {
    const worker = loadWorker(["wg-shell-v1"]);
    await worker.dispatch("install");

    assert.equal(worker.hasSkippedWaiting(), true);
  });
});
