/** Server-only reads for /admin/users/[id]. Account metadata only: never resume text, documents or prompts. */
import type { StaffRole } from "@/lib/access/types";
import { supabaseAccessDb } from "@/lib/access/db";
import { utcMonthWindow } from "@/lib/access/limits";

import { derivePlanState, type PlanState } from "./plan-state";
import { failureOf, run } from "./store-supabase";
import type { Result } from "./store";

export type AuthFacts = { email: string | null; createdAt: string | null; lastSignInAt: string | null; emailConfirmed: boolean };
export type ProfileFacts = { fullName: string | null; email: string | null; createdAt: string | null; tier: string; expiresAt: string | null };
export type GrantView = { id: string; kind: "allow" | "deny"; scopeType: string; scopeKey: string; expiresAt: string | null; revokedAt: string | null; reason: string | null; createdAt: string };
export type PaymentView = { id: string; planId: string; amountPaise: number; currency: string; status: string; grantedUntil: string | null; createdAt: string };
export type NoteView = { id: string; authorId: string; body: string; createdAt: string };
export type AuditView = { id: string; actorId: string; action: string; details: Record<string, unknown>; createdAt: string };
export type UsageView = { feature: string; month: number; total: number };
export type AiUsageView = { month: { requests: number; costUsd: number; inputTokens: number; outputTokens: number }; byFeature: { feature: string; requests: number; costUsd: number }[] };

export type UserDetail = {
  auth: Result<AuthFacts | null>;
  profile: Result<ProfileFacts | null>;
  role: Result<StaffRole | null>;
  suspended: Result<{ suspended: boolean; reason: string | null }>;
  grants: Result<GrantView[]>;
  payments: Result<PaymentView[]>;
  usage: Result<UsageView[]>;
  aiUsage: Result<AiUsageView>;
  notes: Result<NoteView[]>;
  audit: Result<AuditView[]>;
  planState: PlanState;
};

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

type Row = Record<string, unknown>;

function rows(data: unknown): Row[] {
  return Array.isArray(data) ? (data as Row[]) : [];
}

// PostgREST builders are chained per call site; their generic types are not worth spelling out.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Builder = any;

async function select(scope: string, table: string, columns: string, build: (q: Builder) => PromiseLike<{ data: unknown; error: unknown }>): Promise<Result<Row[]>> {
  return run(scope, async (admin) => {
    const { data, error } = await build(admin.from(table).select(columns));
    return error ? failureOf(scope, error) : { kind: "ok", value: rows(data) };
  });
}

function mapResult<T, U>(result: Result<T>, map: (value: T) => U): Result<U> {
  return result.kind === "ok" ? { kind: "ok", value: map(result.value) } : result;
}

export async function loadUserDetail(userId: string, now: Date = new Date()): Promise<UserDetail> {
  const monthSince = utcMonthWindow(now).since.toISOString();
  const [auth, profile, role, status, grants, payments, usage, ai, notes, audit] = await Promise.all([
    run<AuthFacts | null>("detail-auth", async (admin) => {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) return failureOf("detail-auth", error);
      const user = data?.user;
      return { kind: "ok", value: user ? { email: user.email ?? null, createdAt: user.created_at ?? null, lastSignInAt: user.last_sign_in_at ?? null, emailConfirmed: Boolean(user.email_confirmed_at) } : null };
    }),
    select("detail-profile", "profiles", "full_name, email, created_at, subscription_tier, subscription_expires_at", (q) => q.eq("id", userId).limit(1)),
    supabaseAccessDb.readStaffRole(userId),
    select("detail-status", "account_status", "status, reason", (q) => q.eq("user_id", userId).limit(1)),
    select("detail-grants", "access_grants", "id, kind, scope_type, scope_key, expires_at, revoked_at, reason, created_at", (q) => q.eq("user_id", userId).order("created_at", { ascending: false }).limit(50)),
    select("detail-payments", "payments", "id, plan_id, amount_paise, currency, status, granted_until, created_at", (q) => q.eq("user_id", userId).order("created_at", { ascending: false }).limit(50)),
    select("detail-usage", "feature_usage", "feature, created_at", (q) => q.eq("user_id", userId).order("created_at", { ascending: false }).limit(2000)),
    select("detail-ai", "ai_usage", "feature, input_tokens, output_tokens, estimated_cost_usd, created_at", (q) => q.eq("user_id", userId).neq("model", "quota").gte("created_at", monthSince).limit(2000)),
    select("detail-notes", "admin_notes", "id, author_id, body, created_at", (q) => q.eq("user_id", userId).order("created_at", { ascending: false }).limit(50)),
    select("detail-audit", "admin_audit_log", "id, actor_id, action, details, created_at", (q) => q.eq("target_user_id", userId).order("created_at", { ascending: false }).limit(20)),
  ]);

  const profileFacts = mapResult(profile, (list): ProfileFacts | null => {
    const r = list[0];
    return r ? { fullName: str(r.full_name), email: str(r.email), createdAt: str(r.created_at), tier: str(r.subscription_tier) ?? "free", expiresAt: str(r.subscription_expires_at) } : null;
  });
  const grantViews = mapResult(grants, (list): GrantView[] =>
    list.map((r) => ({ id: String(r.id), kind: r.kind === "deny" ? "deny" : "allow", scopeType: String(r.scope_type), scopeKey: String(r.scope_key), expiresAt: str(r.expires_at), revokedAt: str(r.revoked_at), reason: str(r.reason), createdAt: String(r.created_at) })),
  );
  const complimentary = grantViews.kind === "ok" && grantViews.value.some((g) =>
    g.kind === "allow" && g.scopeType === "plan" && !g.revokedAt && (!g.expiresAt || new Date(g.expiresAt) > now));
  const prof = profileFacts.kind === "ok" ? profileFacts.value : null;

  return {
    auth,
    profile: profileFacts,
    role,
    suspended: mapResult(status, (list) => ({ suspended: list[0]?.status === "suspended", reason: str(list[0]?.reason) })),
    grants: grantViews,
    payments: mapResult(payments, (list) => list.map((r) => ({ id: String(r.id), planId: String(r.plan_id), amountPaise: num(r.amount_paise), currency: String(r.currency), status: String(r.status), grantedUntil: str(r.granted_until), createdAt: String(r.created_at) }))),
    usage: mapResult(usage, (list) => {
      const byFeature = new Map<string, UsageView>();
      for (const r of list) {
        const key = String(r.feature);
        const entry = byFeature.get(key) ?? { feature: key, month: 0, total: 0 };
        byFeature.set(key, { ...entry, total: entry.total + 1, month: entry.month + (String(r.created_at) >= monthSince ? 1 : 0) });
      }
      return [...byFeature.values()].sort((a, b) => b.total - a.total);
    }),
    aiUsage: mapResult(ai, (list) => {
      const byFeature = new Map<string, { feature: string; requests: number; costUsd: number }>();
      let costUsd = 0, inputTokens = 0, outputTokens = 0;
      for (const r of list) {
        const key = String(r.feature);
        const cost = num(r.estimated_cost_usd);
        const entry = byFeature.get(key) ?? { feature: key, requests: 0, costUsd: 0 };
        byFeature.set(key, { ...entry, requests: entry.requests + 1, costUsd: entry.costUsd + cost });
        costUsd += cost; inputTokens += num(r.input_tokens); outputTokens += num(r.output_tokens);
      }
      return { month: { requests: list.length, costUsd, inputTokens, outputTokens }, byFeature: [...byFeature.values()].sort((a, b) => b.costUsd - a.costUsd) };
    }),
    notes: mapResult(notes, (list) => list.map((r) => ({ id: String(r.id), authorId: String(r.author_id), body: String(r.body), createdAt: String(r.created_at) }))),
    audit: mapResult(audit, (list) => list.map((r) => ({ id: String(r.id), actorId: String(r.actor_id), action: String(r.action), details: (r.details && typeof r.details === "object" ? r.details : {}) as Record<string, unknown>, createdAt: String(r.created_at) }))),
    planState: derivePlanState({ tier: prof?.tier ?? null, expiresAt: prof?.expiresAt ?? null, hasComplimentary: complimentary, now }),
  };
}
