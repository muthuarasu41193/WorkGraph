/** What the admin write actions need from the database. Injected so the rules can be tested without one. */
import type { Read } from "@/lib/access/db";
import type { StaffRole } from "@/lib/access/types";

export type Result<T> = Read<T>;

export type AuditEntry = {
  actorId: string;
  action: string;
  targetUserId: string | null;
  /** Metadata only. Never resume text, documents, prompts or note text. */
  details: Record<string, unknown>;
};

export type GrantRecord = {
  id: string;
  userId: string;
  kind: "allow" | "deny";
  scopeType: "feature" | "plan";
  scopeKey: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
};

export type NewGrant = {
  userId: string;
  kind: "allow" | "deny";
  scopeType: "feature" | "plan";
  scopeKey: string;
  expiresAt: Date | null;
  reason: string | null;
  grantedBy: string;
};

export interface AdminWriteStore {
  userExists(userId: string): Promise<Result<boolean>>;
  readRole(userId: string): Promise<Result<StaffRole | null>>;
  /** Looks up a user id by id or exact email (profiles). */
  findUserId(identifier: string): Promise<Result<string | null>>;
  insertAudit(entry: AuditEntry): Promise<Result<null>>;
  insertGrant(grant: NewGrant): Promise<Result<{ id: string }>>;
  readGrant(userId: string, grantId: string): Promise<Result<GrantRecord | null>>;
  revokeGrant(userId: string, grantId: string, now: Date): Promise<Result<boolean>>;
  setGrantExpiry(userId: string, grantId: string, expiresAt: Date): Promise<Result<boolean>>;
  setSuspended(userId: string, suspended: boolean, reason: string | null, actorId: string): Promise<Result<null>>;
  insertNote(userId: string, authorId: string, body: string): Promise<Result<{ id: string }>>;
  insertRole(userId: string, role: StaffRole, grantedBy: string): Promise<Result<null>>;
  updateRole(userId: string, role: StaffRole): Promise<Result<null>>;
  deleteRole(userId: string): Promise<Result<null>>;
}

export type ActionCode =
  | "forbidden"
  | "not_found"
  | "invalid"
  | "conflict"
  | "setup_required"
  | "failed";

export type ActionResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 403 | 404 | 409 | 500 | 503; code: ActionCode; message: string };

export const SETUP_MESSAGE =
  "The admin database tables are not set up yet. Apply the SQL bundle (supabase/founder-panel-run-now.sql) first.";

export function fail(code: ActionCode, message: string): Extract<ActionResult, { ok: false }> {
  const status = { forbidden: 403, not_found: 404, invalid: 400, conflict: 409, setup_required: 503, failed: 500 } as const;
  return { ok: false, status: status[code], code, message };
}

export const setupRequired = () => fail("setup_required", SETUP_MESSAGE);
