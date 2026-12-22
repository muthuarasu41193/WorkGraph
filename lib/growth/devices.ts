/**
 * A short limit on browsers per account, to slow down sharing one login. Off unless
 * DEVICE_LIMITS_ENABLED=true. It fails open: a browser with no id yet, a database error or a missing
 * table never locks anyone out. The browser id is a random cookie; only its hash is stored.
 */
import { createHash } from "node:crypto";

import { cookies } from "next/headers";

import { isMissingRelationError } from "@/lib/db/missing-relation";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { DEVICE_COOKIE, isDeviceId } from "./device-cookie";
import { deviceLimit, deviceLimitsEnabled } from "./flags";

export const hashDevice = (id: string) => createHash("sha256").update(id).digest("hex");

/** Paths where the cookie is set: only places that open paid or limited content. */
export function needsDeviceCookie(pathname: string): boolean {
  return /^\/(interview-vault|prep-pack|api\/questions|api\/prep-pack|api\/devices)(\/|$)/.test(pathname);
}

export type DeviceDeps = {
  enabled?: boolean;
  limit?: number;
  readCookie?: () => Promise<string | undefined>;
  register?: (userId: string, hash: string, limit: number) => Promise<"ok" | "limit">;
  onError?: (error: unknown) => void;
};

async function registerInDatabase(userId: string, hash: string, limit: number): Promise<"ok" | "limit"> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("devices_unavailable");
  const { data, error } = await admin.rpc("register_device", { p_user: userId, p_hash: hash, p_limit: limit });
  if (error) throw error;
  return data === "limit" ? "limit" : "ok";
}

/** True when this browser may use the account's paid and limited content. */
export async function deviceAllowed(userId: string, deps: DeviceDeps = {}): Promise<boolean> {
  if (!(deps.enabled ?? deviceLimitsEnabled())) return true;
  try {
    const id = await (deps.readCookie ?? (async () => (await cookies()).get(DEVICE_COOKIE)?.value))();
    if (!isDeviceId(id)) return true;
    return (await (deps.register ?? registerInDatabase)(userId, hashDevice(id), deps.limit ?? deviceLimit())) === "ok";
  } catch (error) {
    if (!isMissingRelationError(error)) (deps.onError ?? ((e) => logRouteError("devices/check", e)))(error);
    return true;
  }
}

/** Forgets every other browser of this account, so the next ones count again. Returns how many went. */
export async function forgetOtherDevices(userId: string, currentId: string | undefined): Promise<number> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("devices_unavailable");
  const query = admin.from("user_devices").delete().eq("user_id", userId);
  const { data, error } = await (isDeviceId(currentId) ? query.neq("device_hash", hashDevice(currentId)) : query).select("device_hash");
  if (error) throw error;
  return (data ?? []).length;
}
