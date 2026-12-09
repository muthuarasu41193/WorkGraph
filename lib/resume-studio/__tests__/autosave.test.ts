import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import { createAutosaver } from "../autosave.ts";
import { emptyResumeDocument, type ResumeDocument } from "../schema.ts";

type SaveOutcome = { ok: true; version: number } | { ok: false; reason: "stale" | "error" };

function docNamed(name: string): ResumeDocument {
  const doc = emptyResumeDocument();
  doc.header.name = name;
  return doc;
}

const settle = async () => {
  for (let n = 0; n < 6; n += 1) await Promise.resolve();
};

function deferred() {
  let resolve!: (outcome: SaveOutcome) => void;
  const promise = new Promise<SaveOutcome>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("createAutosaver", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  it("coalesces five quick edits into one save of the latest document", async () => {
    const saved: Array<{ name: string; version: number }> = [];
    const saver = createAutosaver({
      version: 3,
      save: async (doc, version) => {
        saved.push({ name: doc.header.name, version });
        return { ok: true, version: version + 1 };
      },
    });
    for (const name of ["a", "b", "c", "d", "e"]) saver.schedule(docNamed(name));
    assert.equal(saver.status(), "unsaved");
    mock.timers.tick(800);
    await settle();
    assert.deepEqual(saved, [{ name: "e", version: 3 }]);
    assert.equal(saver.status(), "saved");
  });

  it("never runs two saves at once and uses the version the last save returned", async () => {
    const first = deferred();
    const calls: Array<{ name: string; version: number }> = [];
    let inFlight = 0;
    let overlap = false;
    const saver = createAutosaver({
      version: 1,
      save: async (doc, version) => {
        inFlight += 1;
        if (inFlight > 1) overlap = true;
        calls.push({ name: doc.header.name, version });
        const outcome = calls.length === 1 ? await first.promise : ({ ok: true, version: version + 1 } as SaveOutcome);
        inFlight -= 1;
        return outcome;
      },
    });
    saver.schedule(docNamed("one"));
    mock.timers.tick(800);
    await settle();
    assert.equal(saver.status(), "saving");
    saver.schedule(docNamed("two"));
    mock.timers.tick(800);
    await settle();
    assert.equal(calls.length, 1, "the second save waits for the first");
    first.resolve({ ok: true, version: 7 });
    await settle();
    assert.deepEqual(calls, [
      { name: "one", version: 1 },
      { name: "two", version: 7 },
    ]);
    assert.equal(overlap, false);
    assert.equal(saver.status(), "saved");
  });

  it("stops on a stale save: status is conflict and later edits do not save", async () => {
    let calls = 0;
    const saver = createAutosaver({
      version: 1,
      save: async () => {
        calls += 1;
        return { ok: false, reason: "stale" };
      },
    });
    saver.schedule(docNamed("a"));
    mock.timers.tick(800);
    await settle();
    assert.equal(saver.status(), "conflict");
    saver.schedule(docNamed("b"));
    mock.timers.tick(800);
    await settle();
    assert.equal(calls, 1);
    assert.equal(saver.status(), "conflict");
  });

  it("reports an error, keeps the edit, and retries on the next schedule", async () => {
    const names: string[] = [];
    let fail = true;
    const saver = createAutosaver({
      version: 1,
      save: async (doc, version) => {
        names.push(doc.header.name);
        return fail ? { ok: false, reason: "error" } : { ok: true, version: version + 1 };
      },
    });
    saver.schedule(docNamed("a"));
    mock.timers.tick(800);
    await settle();
    assert.equal(saver.status(), "error");
    fail = false;
    saver.schedule(docNamed("b"));
    mock.timers.tick(800);
    await settle();
    assert.deepEqual(names, ["a", "b"]);
    assert.equal(saver.status(), "saved");
  });

  it("treats a thrown save as an error", async () => {
    const saver = createAutosaver({
      version: 1,
      save: async () => {
        throw new Error("network down");
      },
    });
    saver.schedule(docNamed("a"));
    mock.timers.tick(800);
    await settle();
    assert.equal(saver.status(), "error");
  });

  it("flush saves the pending edit now and resolves after the save", async () => {
    const saved: string[] = [];
    const saver = createAutosaver({
      version: 1,
      save: async (doc, version) => {
        saved.push(doc.header.name);
        return { ok: true, version: version + 1 };
      },
    });
    saver.schedule(docNamed("late"));
    await saver.flush();
    assert.deepEqual(saved, ["late"]);
    assert.equal(saver.status(), "saved");
  });

  it("flush with nothing pending resolves without saving", async () => {
    let calls = 0;
    const saver = createAutosaver({
      version: 1,
      save: async (_doc, version) => {
        calls += 1;
        return { ok: true, version };
      },
    });
    await saver.flush();
    assert.equal(calls, 0);
    assert.equal(saver.status(), "saved");
  });
  it("reports each status change to onStatus, once per change", async () => {
    const seen: string[] = [];
    const saver = createAutosaver({
      version: 1,
      onStatus: (status) => seen.push(status),
      save: async (_doc, version) => ({ ok: true, version: version + 1 }),
    });
    saver.schedule(docNamed("a"));
    saver.schedule(docNamed("b"));
    mock.timers.tick(800);
    await settle();
    assert.deepEqual(seen, ["unsaved", "saving", "saved"]);
  });
  it("retries a failed save by itself, a few times, then waits for the next edit", async () => {
    let calls = 0;
    const saver = createAutosaver({
      version: 1,
      retryMs: 5000,
      save: async () => {
        calls += 1;
        return { ok: false, reason: "error" };
      },
    });
    saver.schedule(docNamed("a"));
    mock.timers.tick(800);
    await settle();
    assert.equal(calls, 1);
    for (let n = 0; n < 6; n += 1) {
      mock.timers.tick(5000);
      await settle();
    }
    assert.equal(calls, 4, "one save plus three automatic retries, then it stops");
    assert.equal(saver.status(), "error");
  });

  it("an automatic retry that works clears the error", async () => {
    let calls = 0;
    const saver = createAutosaver({
      version: 1,
      retryMs: 5000,
      save: async (_doc, version) => {
        calls += 1;
        return calls === 1 ? { ok: false, reason: "error" } : { ok: true, version: version + 1 };
      },
    });
    saver.schedule(docNamed("a"));
    mock.timers.tick(800);
    await settle();
    assert.equal(saver.status(), "error");
    mock.timers.tick(5000);
    await settle();
    assert.equal(saver.status(), "saved");
  });
});
