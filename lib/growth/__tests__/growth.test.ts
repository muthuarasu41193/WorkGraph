/** Phase 5: flags, reminders, ambassadors, device limit and search helpers. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { unlockQuestion, viewQuestion, type QuestionAccessDb } from "../../questions/access.ts";
import type { QuestionSummary } from "../../questions/taxonomy.ts";
import { applicationSchema, CODE_PATTERN, newAmbassadorCode, REFERRAL_COOKIE } from "../ambassador.ts";
import { handleAmbassadorApply, handleReferralClaim, type AmbassadorDeps } from "../ambassador-handle.ts";
import type { AmbassadorStore } from "../ambassador-store.ts";
import { deviceAllowed, hashDevice } from "../devices.ts";
import { isDeviceId, needsDeviceCookie } from "../device-cookie.ts";
import { ambassadorsEnabled, DEFAULT_DEVICE_LIMIT, deviceLimit, deviceLimitsEnabled, remindersEnabled } from "../flags.ts";
import { cronAuthorized, handleReminderConsent, handleUnsubscribe, runReminders } from "../reminder-handle.ts";
import type { ConsentedInterview, ReminderStore } from "../reminder-store.ts";
import { buildReminderEmail, dueReminders } from "../reminders.ts";
import { isFilteredView, jsonLdString, questionDescription, questionSitemapEntries } from "../seo.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const TOKEN = "a".repeat(64);
const allow = () => ({ allowed: true, retryAfterSec: 0 });

describe("flags", () => {
  it("are all closed unless set to true", () => {
    for (const flag of [remindersEnabled, ambassadorsEnabled, deviceLimitsEnabled]) {
      assert.equal(flag({}), false);
      assert.equal(flag({ REMINDER_EMAILS_ENABLED: "yes", AMBASSADORS_ENABLED: "1", DEVICE_LIMITS_ENABLED: "on" }), false);
    }
    assert.equal(remindersEnabled({ REMINDER_EMAILS_ENABLED: " TRUE " }), true);
  });

  it("keeps the device limit between 2 and 10", () => {
    assert.equal(deviceLimit({}), DEFAULT_DEVICE_LIMIT);
    assert.equal(deviceLimit({ DEVICE_LIMIT: "1" }), DEFAULT_DEVICE_LIMIT);
    assert.equal(deviceLimit({ DEVICE_LIMIT: "99" }), DEFAULT_DEVICE_LIMIT);
    assert.equal(deviceLimit({ DEVICE_LIMIT: "5" }), 5);
  });
});

describe("reminder timing and wording", () => {
  const rows = [
    { id: "a", userId: "u", company: "Acme", role: "Engineer", nextStepDate: "2027-01-13" },
    { id: "b", userId: "u", company: "Globex", role: "Analyst", nextStepDate: "2027-01-11" },
    { id: "c", userId: "u", company: "Initech", role: "QA", nextStepDate: "2027-01-12" },
    { id: "d", userId: "u", company: "Past", role: "Dev", nextStepDate: "2027-01-10" },
  ];

  it("is due exactly 3 days and 1 day before, never on the day or after", () => {
    const due = dueReminders(rows, "2027-01-10");
    assert.deepEqual(due.map((row) => [row.id, row.daysBefore]), [["a", 3], ["b", 1]]);
  });

  it("escapes names, links to the plan and carries the unsubscribe headers", () => {
    const email = buildReminderEmail({
      reminder: { id: "a", userId: "u", company: `<b>Evil</b>\nBcc: x@y.z`, role: "Dev", nextStepDate: "2027-01-13", daysBefore: 1 },
      planUrl: "https://getworkgraph.com/prep-pack/countdown?application=a",
      unsubscribeUrl: `https://getworkgraph.com/unsubscribe/${TOKEN}`,
      unsubscribePostUrl: `https://getworkgraph.com/api/reminders/unsubscribe/${TOKEN}`,
    });
    assert.ok(!email.html.includes("<b>Evil"));
    assert.ok(!email.subject.includes("\n"));
    assert.match(email.text, /Stop them any time: https:\/\/getworkgraph\.com\/unsubscribe\//);
    assert.match(email.headers["List-Unsubscribe"], /api\/reminders\/unsubscribe\//);
    assert.equal(email.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  });
});

function fakeReminderStore(overrides: Partial<ReminderStore> = {}) {
  const log = { claimed: new Set<string>(), released: [] as string[], consent: [] as boolean[] };
  const interview: ConsentedInterview = {
    id: "app-1",
    userId: USER,
    company: "Acme",
    role: "Engineer",
    nextStepDate: "2027-01-11",
    token: TOKEN,
  };
  const store: ReminderStore = {
    getPref: async () => ({ enabled: true }),
    setConsent: async (_user, enabled) => void log.consent.push(enabled),
    unsubscribe: async (token) => token === TOKEN,
    tokenState: async () => "on",
    listDue: async () => [interview],
    claimSend: async (user, app, days) => {
      const key = `${user}:${app}:${days}`;
      if (log.claimed.has(key)) return false;
      log.claimed.add(key);
      return true;
    },
    releaseSend: async (user, app, days) => void log.released.push(`${user}:${app}:${days}`),
    email: async () => "person@example.com",
    ...overrides,
  };
  return { store, log };
}

const NOW = new Date("2027-01-10T04:00:00Z");

describe("runReminders", () => {
  it("does nothing while the flag is off, and reads nothing", async () => {
    let read = false;
    const { store } = fakeReminderStore({ listDue: async () => { read = true; return []; } });
    const result = await runReminders({ store, enabled: false, now: NOW, send: async () => { throw new Error("sent"); } });
    assert.deepEqual(result, { skipped: "disabled", due: 0, sent: 0, failed: 0 });
    assert.equal(read, false);
  });

  it("sends each reminder once, even if the job runs twice", async () => {
    const sent: string[] = [];
    const { store } = fakeReminderStore();
    const deps = { store, enabled: true, now: NOW, baseUrl: "https://getworkgraph.com", send: async (m: { to: string }) => (sent.push(m.to), { ok: true } as const) };
    assert.equal((await runReminders(deps)).sent, 1);
    assert.equal((await runReminders(deps)).sent, 0);
    assert.deepEqual(sent, ["person@example.com"]);
  });

  it("frees a reminder whose email failed, so the next run retries it", async () => {
    const { store, log } = fakeReminderStore();
    const result = await runReminders({ store, enabled: true, now: NOW, send: async () => ({ ok: false, error: "x" }) });
    assert.equal(result.failed, 1);
    assert.deepEqual(log.released, [`${USER}:app-1:1`]);
  });
});

const req = (url: string, init: RequestInit = {}) =>
  new Request(`https://getworkgraph.com${url}`, { method: "POST", headers: { host: "getworkgraph.com", ...(init.headers as object) }, ...init });

describe("reminder routes", () => {
  it("consent: closed flag, signed out and foreign origin are refused", async () => {
    const { store } = fakeReminderStore();
    const body = JSON.stringify({ enabled: true });
    assert.equal((await handleReminderConsent(req("/api/reminders/consent", { body }), { store, enabled: false, getUser: async () => ({ id: USER }) })).status, 404);
    assert.equal((await handleReminderConsent(req("/api/reminders/consent", { body }), { store, enabled: true, getUser: async () => null })).status, 401);
    assert.equal(
      (await handleReminderConsent(req("/api/reminders/consent", { body, headers: { origin: "https://evil.example" } }), { store, enabled: true, getUser: async () => ({ id: USER }) })).status,
      403,
    );
  });

  it("consent: rejects extra fields and stores yes", async () => {
    const { store, log } = fakeReminderStore();
    const deps = { store, enabled: true, getUser: async () => ({ id: USER }), rateLimit: allow };
    assert.equal((await handleReminderConsent(req("/x", { body: JSON.stringify({ enabled: true, user_id: "z" }) }), deps)).status, 400);
    assert.equal((await handleReminderConsent(req("/x", { body: JSON.stringify({ enabled: true }) }), deps)).status, 200);
    assert.deepEqual(log.consent, [true]);
  });

  it("unsubscribe: works with the flag off, needs no sign-in, refuses bad tokens", async () => {
    const { store } = fakeReminderStore();
    const deps = { store, rateLimit: allow, ip: () => "1.1.1.1" };
    assert.equal((await handleUnsubscribe(req("/x"), "short", deps)).status, 404);
    assert.equal((await handleUnsubscribe(req("/x"), "b".repeat(64), deps)).status, 404);
    const form = await handleUnsubscribe(req("/x", { body: "" }), TOKEN, deps);
    assert.equal(form.status, 303);
    const oneClick = await handleUnsubscribe(req("/x", { body: "List-Unsubscribe=One-Click" }), TOKEN, deps);
    assert.equal(oneClick.status, 200);
  });

  it("cron: needs the exact secret", () => {
    const withAuth = (value: string) => new Request("https://getworkgraph.com/api/cron/reminders", { headers: { authorization: value } });
    assert.equal(cronAuthorized(withAuth("Bearer s3cret"), "s3cret"), true);
    assert.equal(cronAuthorized(withAuth("Bearer s3cre"), "s3cret"), false);
    assert.equal(cronAuthorized(withAuth("Bearer s3cret"), undefined), false);
    assert.equal(cronAuthorized(new Request("https://getworkgraph.com/"), "s3cret"), false);
  });
});

describe("ambassadors", () => {
  it("makes 8-character codes without look-alike characters", () => {
    for (let i = 0; i < 50; i += 1) {
      const code = newAmbassadorCode();
      assert.match(code, CODE_PATTERN);
      assert.doesNotMatch(code, /[01OIL]/);
    }
  });

  it("accepts a plain college name only, and only with the agreement", () => {
    assert.ok(applicationSchema.safeParse({ college: "St. Xavier's College (Autonomous)", agreed: true }).success);
    assert.ok(!applicationSchema.safeParse({ college: "<script>x</script>", agreed: true }).success);
    assert.ok(!applicationSchema.safeParse({ college: "https://spam.example", agreed: true }).success);
    assert.ok(!applicationSchema.safeParse({ college: "Good College", agreed: false }).success);
    assert.ok(!applicationSchema.safeParse({ college: "Good College", agreed: true, status: "approved" }).success);
  });

  function fakeAmbassadors(claim: AmbassadorStore["claim"] = async () => "claimed") {
    const calls: string[] = [];
    const store: AmbassadorStore = {
      mine: async () => null,
      apply: async (_user, college) => (calls.push(`apply:${college}`), "created"),
      claim: async (user, code) => (calls.push(`claim:${code}`), claim(user, code, NOW)),
      list: async () => [],
      decide: async () => true,
    };
    return { store, calls };
  }
  const deps = (store: AmbassadorStore, extra: Partial<AmbassadorDeps> = {}): AmbassadorDeps => ({
    store,
    enabled: true,
    getUser: async () => ({ id: USER }),
    rateLimit: allow,
    ...extra,
  });

  it("apply: closed while the flag is off; never lets a person set their own status", async () => {
    const { store, calls } = fakeAmbassadors();
    const body = JSON.stringify({ college: "Good College", agreed: true });
    assert.equal((await handleAmbassadorApply(req("/x", { body }), deps(store, { enabled: false }))).status, 404);
    assert.equal((await handleAmbassadorApply(req("/x", { body: JSON.stringify({ college: "Good College", agreed: true, status: "approved" }) }), deps(store))).status, 400);
    assert.equal((await handleAmbassadorApply(req("/x", { body }), deps(store))).status, 200);
    assert.deepEqual(calls, ["apply:Good College"]);
  });

  it("claim: ignores a missing or malformed cookie, clears it after a try", async () => {
    const { store, calls } = fakeAmbassadors();
    assert.equal((await (await handleReferralClaim(req("/x"), deps(store, { readCookie: async () => undefined }))).json()).state, "none");
    assert.equal((await (await handleReferralClaim(req("/x"), deps(store, { readCookie: async () => "'; drop table" }))).json()).state, "none");
    assert.deepEqual(calls, []);
    const ok = await handleReferralClaim(req("/x"), deps(store, { readCookie: async () => "abcd2345" }));
    assert.deepEqual(calls, ["claim:ABCD2345"]);
    assert.match(ok.headers.get("set-cookie") ?? "", new RegExp(`${REFERRAL_COOKIE}=;`));
  });
});

describe("device limit", () => {
  const ID = "123e4567-e89b-42d3-a456-426614174000";

  it("never checks while the flag is off", async () => {
    assert.equal(await deviceAllowed(USER, { enabled: false, readCookie: async () => ID, register: async () => { throw new Error("read"); } }), true);
  });

  it("lets a browser with no id yet through", async () => {
    assert.equal(await deviceAllowed(USER, { enabled: true, readCookie: async () => undefined, register: async () => "limit" }), true);
    assert.equal(await deviceAllowed(USER, { enabled: true, readCookie: async () => "not-an-id", register: async () => "limit" }), true);
  });

  it("refuses only when the database says the account is full, and sends a hash not the id", async () => {
    const seen: string[] = [];
    const register = async (_u: string, hash: string) => (seen.push(hash), "limit" as const);
    assert.equal(await deviceAllowed(USER, { enabled: true, readCookie: async () => ID, register, limit: 3 }), false);
    assert.deepEqual(seen, [hashDevice(ID)]);
    assert.notEqual(seen[0], ID);
  });

  it("fails open on any error", async () => {
    const errors: unknown[] = [];
    const register = async () => { throw new Error("db down"); };
    assert.equal(await deviceAllowed(USER, { enabled: true, readCookie: async () => ID, register, onError: (e) => errors.push(e) }), true);
    assert.equal(errors.length, 1);
  });

  it("sets its cookie only on paid-content paths", () => {
    assert.ok(needsDeviceCookie("/interview-vault/questions/x"));
    assert.ok(needsDeviceCookie("/prep-pack/countdown"));
    assert.ok(needsDeviceCookie("/api/questions/x"));
    assert.ok(!needsDeviceCookie("/"));
    assert.ok(!needsDeviceCookie("/jobs"));
    assert.ok(isDeviceId(ID));
    assert.ok(!isDeviceId("x"));
  });
});

describe("search helpers", () => {
  const question = (id: string): QuestionSummary => ({
    id,
    companySlug: "acme",
    title: "Reverse a linked list",
    role: "Engineer",
    round: "coding",
    topic: "Lists",
    difficulty: "easy",
    experienceLevel: "any",
    driveType: "any",
    location: null,
    label: "practice",
    lastReportedOn: null,
  });

  it("never lets data close the script tag", () => {
    assert.ok(!jsonLdString({ name: "</script><script>alert(1)</script>" }).includes("<"));
  });

  it("describes a question from its labels only, never its text", () => {
    const text = questionDescription(question("1"), "Acme");
    assert.match(text, /Practice question written by WorkGraph/);
    assert.match(text, /Not affiliated with Acme/);
  });

  it("lists only list, company and question pages, and nothing for an empty bank", () => {
    assert.deepEqual(questionSitemapEntries({ companies: [], questions: [] }), []);
    const paths = questionSitemapEntries({ companies: [{ slug: "acme", name: "Acme", jobKeys: [] }], questions: [question("q1")] }).map((entry) => entry.path);
    assert.deepEqual(paths, ["/interview-vault/questions", "/interview-vault/companies/acme", "/interview-vault/questions/q1"]);
  });

  it("treats any filter as a duplicate view", () => {
    assert.equal(isFilteredView({}), false);
    assert.equal(isFilteredView({ round: "coding" }), true);
    assert.equal(isFilteredView({ round: [] }), false);
  });
});

describe("question access with the device limit", () => {
  const Q = "22222222-2222-4222-8222-222222222222";
  const entitlement = async () => ({ allowed: true, used: 0, limit: -1, resetsAt: null, tier: "pass" as const, reason: "ok" as const });
  const db = (deviceAllowed?: QuestionAccessDb["deviceAllowed"]): QuestionAccessDb => ({
    hasUnlock: async () => true,
    unlock: async () => ({ status: "unlocked", used: 1 }),
    readContent: async () => ({ body: "SECRET", checklist: [] }),
    deviceAllowed,
  });

  it("refuses view and unlock on a browser over the limit, without reading the text", async () => {
    let read = false;
    const guarded = { ...db(async () => false), readContent: async () => { read = true; return null; } };
    for (const action of [viewQuestion, unlockQuestion]) {
      assert.deepEqual(await action(USER, Q, { db: guarded, entitlement }), { state: "refused", reason: "devices" });
    }
    assert.equal(read, false);
  });

  it("changes nothing when the check is absent or allows", async () => {
    assert.equal((await viewQuestion(USER, Q, { db: db(), entitlement })).state, "open");
    assert.equal((await viewQuestion(USER, Q, { db: db(async () => true), entitlement })).state, "open");
  });
});
