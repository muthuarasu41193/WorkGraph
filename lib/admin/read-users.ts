/** Server-only user list reads for /admin/users and the CSV export. Capped, paged, indexed columns. */
import { dateBounds } from "./period";
import { failureOf, run } from "./store-supabase";
import { derivePlanState, type PlanState } from "./plan-state";
import { USERS_PAGE_SIZE, sanitizeSearchTerm, type UserListQuery } from "./schemas";
import type { Result } from "./store";
import type { StaffRole } from "@/lib/access/types";
import { uuidSchema } from "@/lib/validation/primitives";

export type UserListItem = {
  id: string;
  email: string | null;
  fullName: string | null;
  createdAt: string;
  planState: PlanState;
  expiresAt: string | null;
  role: StaffRole | null;
  suspended: boolean;
};

export type UserListPage = {
  items: UserListItem[];
  total: number;
  pageSize: number;
  /** True when a table behind a column or filter does not exist yet. */
  setupMissing: boolean;
};

// PostgREST query builders are chained dynamically here; their generic types are not worth spelling out.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Builder = any;
type Admin = Parameters<Parameters<typeof run>[1]>[0];
type ProfileRow = { id: string; full_name: string | null; email: string | null; created_at: string; subscription_tier: string | null; subscription_expires_at: string | null };

const PROFILE_COLUMNS = "id, full_name, email, created_at, subscription_tier, subscription_expires_at";
const FILTER_ID_CAP = 500;
const PAID_TIERS = ["premium", "pro"];

const SORTS: Record<UserListQuery["sort"], { column: string; ascending: boolean }> = {
  newest: { column: "created_at", ascending: false },
  oldest: { column: "created_at", ascending: true },
  name: { column: "full_name", ascending: true },
  email: { column: "email", ascending: true },
};

async function idsFrom(admin: Admin, table: string, apply: (q: Builder) => Builder): Promise<Result<string[]>> {
  const { data, error } = await apply(admin.from(table).select("user_id").limit(FILTER_ID_CAP));
  if (error) return failureOf(`filter-${table}`, error);
  return { kind: "ok", value: ((data ?? []) as { user_id: string }[]).map((row) => row.user_id) };
}

type Flags = { roles: Map<string, StaffRole>; suspended: Set<string>; complimentary: Set<string>; setupMissing: boolean };

async function loadFlags(admin: Admin, ids: string[], now: Date): Promise<Flags> {
  const flags: Flags = { roles: new Map(), suspended: new Set(), complimentary: new Set(), setupMissing: false };
  if (ids.length === 0) return flags;
  const nowIso = now.toISOString();
  const [roles, status, grants] = await Promise.all([
    admin.from("staff_roles").select("user_id, role").in("user_id", ids),
    admin.from("account_status").select("user_id").eq("status", "suspended").in("user_id", ids),
    admin.from("access_grants").select("user_id").eq("kind", "allow").eq("scope_type", "plan").is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`).in("user_id", ids),
  ]);
  for (const [result, label] of [[roles, "roles"], [status, "status"], [grants, "grants"]] as const) {
    if (result.error) {
      if (failureOf(`flags-${label}`, result.error).kind === "missing") flags.setupMissing = true;
      else throw result.error;
    }
  }
  for (const row of (roles.data ?? []) as { user_id: string; role: StaffRole }[]) flags.roles.set(row.user_id, row.role);
  for (const row of (status.data ?? []) as { user_id: string }[]) flags.suspended.add(row.user_id);
  for (const row of (grants.data ?? []) as { user_id: string }[]) flags.complimentary.add(row.user_id);
  return flags;
}

function toItem(row: ProfileRow, flags: Flags, now: Date): UserListItem {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    createdAt: row.created_at,
    expiresAt: row.subscription_expires_at,
    planState: derivePlanState({ tier: row.subscription_tier, expiresAt: row.subscription_expires_at, hasComplimentary: flags.complimentary.has(row.id), now }),
    role: flags.roles.get(row.id) ?? null,
    suspended: flags.suspended.has(row.id),
  };
}

/** Applies search and filters. Returns null when a filter's table is missing. */
async function buildQuery(admin: Admin, query: UserListQuery, now: Date): Promise<Result<Builder>> {
  let q: Builder = admin.from("profiles").select(PROFILE_COLUMNS, { count: "exact" });
  const nowIso = now.toISOString();

  if (query.q) {
    if (uuidSchema.safeParse(query.q).success) q = q.eq("id", query.q);
    else {
      const term = sanitizeSearchTerm(query.q);
      if (!term) q = q.eq("id", "00000000-0000-0000-0000-000000000000");
      else q = q.or(`email.ilike.${term}%,full_name.ilike.%${term}%`);
    }
  }
  const { gte, lt } = dateBounds(query);
  if (gte) q = q.gte("created_at", gte);
  if (lt) q = q.lt("created_at", lt);

  if (query.role) {
    const ids = await idsFrom(admin, "staff_roles", (b: Builder) => b.eq("role", query.role));
    if (ids.kind !== "ok") return ids;
    q = q.in("id", ids.value.length ? ids.value : ["00000000-0000-0000-0000-000000000000"]);
  }
  if (query.status) {
    const ids = await idsFrom(admin, "account_status", (b: Builder) => b.eq("status", "suspended"));
    if (ids.kind !== "ok") return ids;
    if (query.status === "suspended") q = q.in("id", ids.value.length ? ids.value : ["00000000-0000-0000-0000-000000000000"]);
    else if (ids.value.length) q = q.not("id", "in", `(${ids.value.join(",")})`);
  }
  if (query.plan === "complimentary") {
    const ids = await idsFrom(admin, "access_grants", (b: Builder) =>
      b.eq("kind", "allow").eq("scope_type", "plan").is("revoked_at", null).or(`expires_at.is.null,expires_at.gt.${nowIso}`));
    if (ids.kind !== "ok") return ids;
    q = q.in("id", ids.value.length ? ids.value : ["00000000-0000-0000-0000-000000000000"]);
  } else if (query.plan === "paid") {
    q = q.in("subscription_tier", PAID_TIERS).or(`subscription_expires_at.is.null,subscription_expires_at.gt.${nowIso}`);
  } else if (query.plan === "expired") {
    q = q.in("subscription_tier", PAID_TIERS).lte("subscription_expires_at", nowIso);
  } else if (query.plan === "free") {
    q = q.or("subscription_tier.is.null,subscription_tier.eq.free");
  }
  const sort = SORTS[query.sort];
  return { kind: "ok", value: q.order(sort.column, { ascending: sort.ascending }).order("id", { ascending: true }) };
}

export function listUsers(query: UserListQuery, now: Date = new Date()): Promise<Result<UserListPage>> {
  return run("list-users", async (admin) => {
    const built = await buildQuery(admin, query, now);
    if (built.kind !== "ok") return built;
    const from = (query.page - 1) * USERS_PAGE_SIZE;
    const { data, count, error } = await built.value.range(from, from + USERS_PAGE_SIZE - 1);
    if (error) return failureOf("list-users", error);
    const rows = (data ?? []) as ProfileRow[];
    const flags = await loadFlags(admin, rows.map((row) => row.id), now);
    return { kind: "ok", value: { items: rows.map((row) => toItem(row, flags, now)), total: count ?? rows.length, pageSize: USERS_PAGE_SIZE, setupMissing: flags.setupMissing } };
  });
}

const EXPORT_CHUNK = 100;

/** Up to `max` rows for the CSV, in chunks so the id lists stay short. */
export function listUsersForExport(query: UserListQuery, max: number, now: Date = new Date()): Promise<Result<{ items: UserListItem[]; truncated: boolean }>> {
  return run("export-users", async (admin) => {
    const built = await buildQuery(admin, query, now);
    if (built.kind !== "ok") return built;
    const { data, count, error } = await built.value.range(0, max - 1);
    if (error) return failureOf("export-users", error);
    const rows = (data ?? []) as ProfileRow[];
    const chunks: ProfileRow[][] = [];
    for (let i = 0; i < rows.length; i += EXPORT_CHUNK) chunks.push(rows.slice(i, i + EXPORT_CHUNK));
    const items = (
      await Promise.all(chunks.map(async (chunk) => {
        const flags = await loadFlags(admin, chunk.map((row) => row.id), now);
        return chunk.map((row) => toItem(row, flags, now));
      }))
    ).flat();
    return { kind: "ok", value: { items, truncated: (count ?? rows.length) > rows.length } };
  });
}
