import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { readSavedSearches } from "../saved-searches";

const store = new Map<string, string>();

describe("readSavedSearches", () => {
  before(() => {
    Object.assign(globalThis, {
      window: {},
      localStorage: { getItem: (key: string) => store.get(key) ?? null },
    });
  });
  after(() => {
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  // useSyncExternalStore loops forever if an unchanged store gives a new array each read.
  it("returns the same array until the stored value changes", () => {
    const first = readSavedSearches();
    assert.equal(readSavedSearches(), first);

    store.set("wg-saved-searches", JSON.stringify([{ id: "1", name: "Remote", query: "q=remote" }]));
    const next = readSavedSearches();
    assert.notEqual(next, first);
    assert.equal(readSavedSearches(), next);
    assert.equal(next[0]?.name, "Remote");
  });
});
