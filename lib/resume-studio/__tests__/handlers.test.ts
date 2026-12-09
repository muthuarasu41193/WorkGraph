import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Profile } from "../../types.ts";
import {
  handleEnsureBase,
  handleGetDocument,
  handleListDocuments,
  handlePutDocument,
} from "../handlers.ts";
import { RESUME_LIMITS, emptyResumeDocument, type ResumeDocument } from "../schema.ts";
import type {
  ResumeDocumentStore,
  ResumeDocumentSummary,
  SaveResult,
  StoredResumeDocument,
} from "../store.ts";
import { ResumeStoreError } from "../store.ts";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const MY_DOC = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_DOC = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RESUME_LINE = "Cut month-end close from 9 days to 4 at Northwind";

type Row = StoredResumeDocument & { userId: string };
type Body = {
  ok: boolean;
  error?: string;
  document?: StoredResumeDocument;
  documents?: ResumeDocumentSummary[];
  currentVersion?: number;
};

function docWith(text: string): ResumeDocument {
  const doc = emptyResumeDocument();
  doc.header.name = "Zoe Carter";
  doc.sections = [
    {
      id: "s1",
      type: "experience",
      title: "Experience",
      hidden: false,
      items: [
        {
          id: "i1",
          heading: "Finance Manager",
          subheading: "Northwind",
          start: "2021-01",
          end: "",
          current: true,
          bullets: [{ id: "b1", text }],
          tags: [],
        },
      ],
    },
  ];
  return doc;
}

function row(overrides: Partial<Row> & { id: string; userId: string }): Row {
  return {
    title: "Base resume",
    isBase: true,
    templateId: "plain",
    version: 1,
    updatedAt: "2026-12-06T10:00:00.000Z",
    targetJobTitle: null,
    targetCompany: null,
    content: docWith("Original bullet"),
    ...overrides,
  };
}

function summaryOf(r: Row): ResumeDocumentSummary {
  return {
    id: r.id,
    title: r.title,
    isBase: r.isBase,
    templateId: r.templateId,
    version: r.version,
    updatedAt: r.updatedAt,
    targetJobTitle: r.targetJobTitle,
    targetCompany: r.targetCompany,
  };
}

function fakeStore(initial: Row[] = [], options: { fail?: Error; beforeInsert?: (rows: Row[]) => void } = {}) {
  let rows = [...initial];
  const calls: Array<{ op: string; userId: string }> = [];
  const guard = (op: string, userId: string) => {
    calls.push({ op, userId });
    if (options.fail) throw options.fail;
  };
  const store: ResumeDocumentStore = {
    async list(userId) {
      guard("list", userId);
      return rows.filter((r) => r.userId === userId).map(summaryOf);
    },
    async get(userId, id) {
      guard("get", userId);
      const found = rows.find((r) => r.userId === userId && r.id === id);
      return found ?? null;
    },
    async findBase(userId) {
      guard("findBase", userId);
      return rows.find((r) => r.userId === userId && r.isBase) ?? null;
    },
    async insertBase(userId, input) {
      guard("insertBase", userId);
      options.beforeInsert?.(rows);
      if (rows.some((r) => r.userId === userId && r.isBase)) return "exists";
      const created = row({ id: crypto.randomUUID(), userId, title: input.title, content: input.content });
      rows = [...rows, created];
      return created;
    },
    async save(userId, id, input): Promise<SaveResult> {
      guard("save", userId);
      const found = rows.find((r) => r.userId === userId && r.id === id);
      if (!found) return { kind: "missing" };
      if (found.version !== input.expectedVersion) return { kind: "stale", currentVersion: found.version };
      const next: Row = {
        ...found,
        version: found.version + 1,
        title: input.title ?? found.title,
        templateId: input.templateId ?? found.templateId,
        content: input.content ?? found.content,
      };
      rows = rows.map((r) => (r.id === id ? next : r));
      return { kind: "saved", document: next };
    },
  };
  return { store, calls, rows: () => rows };
}

const profile = {
  full_name: "Ravi Menon",
  email: "ravi@example.test",
  headline: "Sales Lead",
  phone: null,
  location: null,
  summary: null,
  skills: ["Negotiation"],
  education: [],
  work_experience: [],
  certifications: [],
  linkedin_url: null,
  github_url: null,
  website_url: null,
} as unknown as Profile;

function seedSources() {
  const asked: string[] = [];
  return {
    asked,
    loadSeedSources: async (userId: string) => {
      asked.push(userId);
      return { snapshot: {}, profile };
    },
  };
}

function captureLogs(run: () => Promise<void>): Promise<string> {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    lines.push(args.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" "));
  };
  return run()
    .then(() => lines.join("\n"))
    .finally(() => {
      console.error = original;
    });
}

const body = (result: { body: unknown }) => result.body as Body;

describe("list documents", () => {
  it("returns only the caller's documents", async () => {
    const { store } = fakeStore([
      row({ id: MY_DOC, userId: ME }),
      row({ id: OTHER_DOC, userId: OTHER, title: "Other person" }),
    ]);
    const result = await handleListDocuments({ userId: ME, store });
    assert.equal(result.status, 200);
    assert.deepEqual(body(result).documents?.map((d) => d.id), [MY_DOC]);
  });

  it("returns 401 for a signed-out caller and never touches the store", async () => {
    const { store, calls } = fakeStore();
    const result = await handleListDocuments({ userId: null, store });
    assert.equal(result.status, 401);
    assert.equal(calls.length, 0);
  });

  it("returns 503 when the store is not configured", async () => {
    const result = await handleListDocuments({ userId: ME, store: null });
    assert.equal(result.status, 503);
  });

  it("returns 503 when the table is not there yet", async () => {
    const { store } = fakeStore([], { fail: new ResumeStoreError("unavailable") });
    const result = await handleListDocuments({ userId: ME, store });
    assert.equal(result.status, 503);
    assert.match(body(result).error ?? "", /not available/i);
  });
});

describe("ensure base", () => {
  it("creates one document from the seed sources and returns it", async () => {
    const { store, rows } = fakeStore();
    const sources = seedSources();
    const result = await handleEnsureBase({ userId: ME, store, ...sources });
    assert.equal(result.status, 200);
    const created = body(result).document;
    assert.ok(created);
    assert.equal(created.isBase, true);
    assert.equal(created.content.header.name, "Ravi Menon");
    assert.equal(rows().length, 1);
    assert.deepEqual(sources.asked, [ME]);
  });

  it("returns the same document when called twice and seeds only once", async () => {
    const { store, rows } = fakeStore();
    const sources = seedSources();
    const first = body(await handleEnsureBase({ userId: ME, store, ...sources })).document;
    const second = body(await handleEnsureBase({ userId: ME, store, ...sources })).document;
    assert.equal(first?.id, second?.id);
    assert.equal(rows().length, 1);
    assert.equal(sources.asked.length, 1);
  });

  it("returns the existing base when another request inserted it first", async () => {
    const winner = row({ id: MY_DOC, userId: ME, title: "Winner" });
    const { store, rows } = fakeStore([], {
      beforeInsert: (current) => {
        if (!current.some((r) => r.id === MY_DOC)) current.push(winner);
      },
    });
    const sources = seedSources();
    const result = await handleEnsureBase({ userId: ME, store, ...sources });
    assert.equal(result.status, 200);
    assert.equal(body(result).document?.id, MY_DOC);
    assert.equal(rows().filter((r) => r.userId === ME && r.isBase).length, 1);
  });

  it("builds a valid header-only base for a user with no resume and an empty profile", async () => {
    const { store } = fakeStore();
    const result = await handleEnsureBase({
      userId: ME,
      store,
      loadSeedSources: async () => ({ snapshot: undefined, profile: null }),
    });
    assert.equal(result.status, 200);
    assert.deepEqual(body(result).document?.content.sections, []);
  });

  it("never reads or writes another user's rows", async () => {
    const { store, calls } = fakeStore([row({ id: OTHER_DOC, userId: OTHER })]);
    await handleEnsureBase({ userId: ME, store, ...seedSources() });
    assert.ok(calls.every((call) => call.userId === ME));
  });

  it("returns 401 signed out without loading seed sources", async () => {
    const { store, calls } = fakeStore();
    const sources = seedSources();
    const result = await handleEnsureBase({ userId: null, store, ...sources });
    assert.equal(result.status, 401);
    assert.equal(calls.length, 0);
    assert.equal(sources.asked.length, 0);
  });
});

describe("get document", () => {
  it("returns 200 for the owner and 404 for another user's id", async () => {
    const { store } = fakeStore([
      row({ id: MY_DOC, userId: ME }),
      row({ id: OTHER_DOC, userId: OTHER }),
    ]);
    const mine = await handleGetDocument({ userId: ME, store, id: MY_DOC });
    assert.equal(mine.status, 200);
    assert.equal(body(mine).document?.id, MY_DOC);

    const theirs = await handleGetDocument({ userId: ME, store, id: OTHER_DOC });
    assert.equal(theirs.status, 404);
    assert.equal(body(theirs).document, undefined);
  });

  it("returns 404 for an id that is not a uuid without querying", async () => {
    const { store, calls } = fakeStore();
    const result = await handleGetDocument({ userId: ME, store, id: "not-a-uuid" });
    assert.equal(result.status, 404);
    assert.equal(calls.length, 0);
  });

  it("returns 401 when signed out", async () => {
    const { store, calls } = fakeStore([row({ id: MY_DOC, userId: ME })]);
    const result = await handleGetDocument({ userId: null, store, id: MY_DOC });
    assert.equal(result.status, 401);
    assert.equal(calls.length, 0);
  });
});

describe("put document", () => {
  it("saves and increments the version", async () => {
    const { store, rows } = fakeStore([row({ id: MY_DOC, userId: ME })]);
    const content = docWith("Edited bullet");
    const result = await handlePutDocument({
      userId: ME,
      store,
      id: MY_DOC,
      body: { expectedVersion: 1, templateId: "compact", title: "  My CV  ", content },
    });
    assert.equal(result.status, 200);
    const saved = body(result).document;
    assert.equal(saved?.version, 2);
    assert.equal(saved?.templateId, "compact");
    assert.equal(saved?.title, "My CV");
    assert.equal(rows()[0].content.sections[0].items[0].bullets[0].text, "Edited bullet");
  });

  it("returns 409 with the current version for a stale save and leaves the content unchanged", async () => {
    const { store, rows } = fakeStore([row({ id: MY_DOC, userId: ME, version: 3 })]);
    const result = await handlePutDocument({
      userId: ME,
      store,
      id: MY_DOC,
      body: { expectedVersion: 2, content: docWith("Stale write") },
    });
    assert.equal(result.status, 409);
    assert.equal(body(result).currentVersion, 3);
    assert.equal(rows()[0].content.sections[0].items[0].bullets[0].text, "Original bullet");
    assert.equal(rows()[0].version, 3);
  });

  it("returns 404 for another user's document and leaves their row unchanged", async () => {
    const { store, rows } = fakeStore([row({ id: OTHER_DOC, userId: OTHER })]);
    const before = JSON.stringify(rows());
    const result = await handlePutDocument({
      userId: ME,
      store,
      id: OTHER_DOC,
      body: { expectedVersion: 1, content: docWith("Hijack") },
    });
    assert.equal(result.status, 404);
    assert.equal(JSON.stringify(rows()), before);
  });

  it("rejects text over the caps, an unknown key and a bad template with 400 and stores nothing", async () => {
    const { store, rows } = fakeStore([row({ id: MY_DOC, userId: ME })]);
    const before = JSON.stringify(rows());
    const tooLong = docWith("x".repeat(RESUME_LIMITS.bulletText + 1));
    const bodies: unknown[] = [
      { expectedVersion: 1, content: tooLong },
      { expectedVersion: 1, content: docWith("ok"), extra: true },
      { expectedVersion: 1, templateId: "fancy" },
      { expectedVersion: 1, title: "" },
      { expectedVersion: 0, title: "x" },
      { title: "no version" },
    ];
    for (const sent of bodies) {
      const result = await handlePutDocument({ userId: ME, store, id: MY_DOC, body: sent });
      assert.equal(result.status, 400, JSON.stringify(sent).slice(0, 80));
    }
    assert.equal(JSON.stringify(rows()), before);
  });

  it("rejects content over the byte cap with 400", async () => {
    const { store, rows } = fakeStore([row({ id: MY_DOC, userId: ME })]);
    const big = docWith("ok");
    big.sections = Array.from({ length: RESUME_LIMITS.sections }, (_, s) => ({
      id: `s${s}`,
      type: "custom" as const,
      title: "Custom",
      hidden: false,
      items: Array.from({ length: RESUME_LIMITS.itemsPerSection }, (_, i) => ({
        id: `i${s}-${i}`,
        heading: "h".repeat(RESUME_LIMITS.heading),
        subheading: "s".repeat(RESUME_LIMITS.heading),
        start: "",
        end: "",
        current: false,
        bullets: Array.from({ length: 5 }, (_, b) => ({ id: `b${s}-${i}-${b}`, text: "t".repeat(RESUME_LIMITS.bulletText) })),
        tags: [],
      })),
    }));
    const result = await handlePutDocument({ userId: ME, store, id: MY_DOC, body: { expectedVersion: 1, content: big } });
    assert.equal(result.status, 400);
    assert.equal(rows()[0].version, 1);
  });

  it("returns 400 for a body with nothing to change", async () => {
    const { store } = fakeStore([row({ id: MY_DOC, userId: ME })]);
    for (const sent of [{ expectedVersion: 1 }, null, "text", []]) {
      const result = await handlePutDocument({ userId: ME, store, id: MY_DOC, body: sent });
      assert.equal(result.status, 400);
    }
  });

  it("returns 401 signed out and never touches the store", async () => {
    const { store, calls } = fakeStore([row({ id: MY_DOC, userId: ME })]);
    const result = await handlePutDocument({
      userId: null,
      store,
      id: MY_DOC,
      body: { expectedVersion: 1, title: "x" },
    });
    assert.equal(result.status, 401);
    assert.equal(calls.length, 0);
  });
});

describe("store failures", () => {
  it("answer with a generic message and log no resume text", async () => {
    const leak = new Error(`failed on ${RESUME_LINE} for ravi@example.test`);
    const { store } = fakeStore([row({ id: MY_DOC, userId: ME })], { fail: leak });
    const outcomes: Array<{ status: number; body: unknown }> = [];
    const log = await captureLogs(async () => {
      outcomes.push(await handleListDocuments({ userId: ME, store }));
      outcomes.push(await handleGetDocument({ userId: ME, store, id: MY_DOC }));
      outcomes.push(await handleEnsureBase({ userId: ME, store, ...seedSources() }));
      outcomes.push(
        await handlePutDocument({ userId: ME, store, id: MY_DOC, body: { expectedVersion: 1, title: "x" } }),
      );
    });
    for (const outcome of outcomes) {
      assert.equal(outcome.status, 500);
      const text = JSON.stringify(outcome.body);
      assert.equal(text.includes(RESUME_LINE), false);
      assert.equal(text.includes("ravi@example.test"), false);
    }
    assert.equal(log.includes(RESUME_LINE), false);
    assert.equal(log.includes("ravi@example.test"), false);
  });
});
