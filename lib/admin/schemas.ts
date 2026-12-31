/** Request bodies for admin writes. Strict: unknown keys are rejected, so a client cannot smuggle a user id. */
import { z } from "zod";

import { PAID_FEATURES } from "@/lib/subscription/features";
import { uuidSchema } from "@/lib/validation/primitives";

const reason = z.string().trim().max(500).optional();
const featureKey = z.enum(PAID_FEATURES);
const days = z.number().int().min(1).max(365);
const optionalDays = days.nullable().optional();

export const userActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("grant_feature"), feature: featureKey, expiresInDays: optionalDays, reason }).strict(),
  z.object({ action: z.literal("block_feature"), feature: featureKey, expiresInDays: optionalDays, reason }).strict(),
  z.object({ action: z.literal("revoke_grant"), grantId: uuidSchema }).strict(),
  z.object({ action: z.literal("grant_pass_days"), days, reason }).strict(),
  z.object({ action: z.literal("extend_grant"), grantId: uuidSchema, days }).strict(),
  z.object({ action: z.literal("suspend"), reason }).strict(),
  z.object({ action: z.literal("reactivate") }).strict(),
  z.object({ action: z.literal("add_note"), body: z.string().trim().min(1).max(2000) }).strict(),
]);

export type UserAction = z.infer<typeof userActionSchema>;

export const staffActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), identifier: z.string().trim().min(3).max(254), role: z.enum(["admin", "support"]) }).strict(),
  z.object({ action: z.literal("set_role"), userId: uuidSchema, role: z.enum(["admin", "support"]) }).strict(),
  z.object({ action: z.literal("remove"), userId: uuidSchema }).strict(),
]);

export type StaffAction = z.infer<typeof staffActionSchema>;

export const USER_SORTS = ["newest", "oldest", "name", "email"] as const;
export const USER_PLAN_FILTERS = ["paid", "complimentary", "expired", "free"] as const;

export const userListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  plan: z.enum(USER_PLAN_FILTERS).optional(),
  role: z.enum(["founder", "admin", "support"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sort: z.enum(USER_SORTS).default("newest"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;

export const USERS_PAGE_SIZE = 25;
export const EXPORT_MAX_ROWS = 2000;

/** Reads search params leniently: bad values fall back to defaults instead of erroring. */
export function parseUserListQuery(params: Record<string, string | string[] | undefined>): UserListQuery {
  const flat: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(params)) {
    const single = Array.isArray(value) ? value[0] : value;
    if (single !== undefined && single !== "") flat[key] = single;
  }
  const parsed = userListQuerySchema.safeParse(flat);
  if (parsed.success) return parsed.data;
  const safe: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (userListQuerySchema.shape[key as keyof typeof userListQuerySchema.shape]?.safeParse(value).success) safe[key] = value;
  }
  return userListQuerySchema.parse(safe);
}

/** Make a search term safe for an ilike prefix pattern and PostgREST filters. */
export function sanitizeSearchTerm(term: string): string {
  return term.replace(/[^\p{L}\p{N}@.+\-_' ]/gu, "").replace(/[\\%_]/g, (c) => `\\${c}`).slice(0, 100);
}
