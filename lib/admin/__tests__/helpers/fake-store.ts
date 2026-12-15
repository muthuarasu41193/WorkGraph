import type { StaffRole } from "../../../access/types.ts";
import type { AdminWriteStore, AuditEntry, GrantRecord, NewGrant, Result } from "../../store.ts";

export const ok = <T>(value: T): Result<T> => ({ kind: "ok", value });
const MISSING = { kind: "missing" } as const;

export type MissingTable = "audit" | "grants" | "status" | "notes" | "roles";

export type FakeState = {
  users: Set<string>;
  roles: Map<string, StaffRole>;
  grants: GrantRecord[];
  audit: AuditEntry[];
  notes: { userId: string; authorId: string; body: string }[];
  suspended: Map<string, string | null>;
  emails: Map<string, string>;
  /** Tables that behave as "not migrated yet". */
  missing: Set<MissingTable>;
  failAction: boolean;
};

export function freshState(): FakeState {
  return { users: new Set(), roles: new Map(), grants: [], audit: [], notes: [], suspended: new Map(), emails: new Map(), missing: new Set(), failAction: false };
}

export function fakeStore(state: FakeState): AdminWriteStore {
  let seq = 0;
  const id = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
  const guard = <T>(table: MissingTable, run: () => Result<T>): Result<T> => {
    if (state.missing.has(table)) return MISSING;
    if (state.failAction && table !== "audit") return { kind: "error" };
    return run();
  };
  return {
    userExists: async (userId) => ok(state.users.has(userId)),
    readRole: async (userId) => guard("roles", () => ok(state.roles.get(userId) ?? null)),
    findUserId: async (identifier) => {
      const byEmail = state.emails.get(identifier.toLowerCase());
      return ok(byEmail ?? (state.users.has(identifier) ? identifier : null));
    },
    insertAudit: async (entry) => guard("audit", () => { state.audit.push(entry); return ok(null); }),
    insertGrant: async (grant: NewGrant) =>
      guard("grants", () => {
        const row: GrantRecord = { id: id(), userId: grant.userId, kind: grant.kind, scopeType: grant.scopeType, scopeKey: grant.scopeKey, expiresAt: grant.expiresAt, revokedAt: null };
        state.grants.push(row);
        return ok({ id: row.id });
      }),
    readGrant: async (userId, grantId) =>
      guard("grants", () => ok(state.grants.find((g) => g.id === grantId && g.userId === userId) ?? null)),
    revokeGrant: async (userId, grantId, now) =>
      guard("grants", () => {
        const index = state.grants.findIndex((g) => g.id === grantId && g.userId === userId && !g.revokedAt);
        if (index < 0) return ok(false);
        state.grants[index] = { ...state.grants[index], revokedAt: now };
        return ok(true);
      }),
    setGrantExpiry: async (userId, grantId, expiresAt) =>
      guard("grants", () => {
        const index = state.grants.findIndex((g) => g.id === grantId && g.userId === userId && !g.revokedAt);
        if (index < 0) return ok(false);
        state.grants[index] = { ...state.grants[index], expiresAt };
        return ok(true);
      }),
    setSuspended: async (userId, suspended, reason) =>
      guard("status", () => {
        if (suspended) state.suspended.set(userId, reason);
        else state.suspended.delete(userId);
        return ok(null);
      }),
    insertNote: async (userId, authorId, body) =>
      guard("notes", () => { state.notes.push({ userId, authorId, body }); return ok({ id: id() }); }),
    insertRole: async (userId, role) => guard("roles", () => { state.roles.set(userId, role); return ok(null); }),
    updateRole: async (userId, role) => guard("roles", () => { state.roles.set(userId, role); return ok(null); }),
    deleteRole: async (userId) => guard("roles", () => { state.roles.delete(userId); return ok(null); }),
  };
}
