/**
 * How much of a Countdown one person may see. Decided on the server; locked days are never rendered.
 * Order: paywall off, Pass (or founder, or grant), blocked account, Company Sprint for this company,
 * the free Countdown. Once the paywall is known to be active, a check that fails keeps the plan at the
 * preview. If that itself cannot be told, nothing is locked.
 */
import type { Entitlement } from "@/lib/subscription/entitlements";

export const FREE_OPEN_DAYS = 3;
export const PREVIEW_DAYS = 1;

export type ClaimStatus = "claimed" | "already" | "limit";

export type CountdownAccess =
  | { openDays: null; reason: "open" | "pass" | "sprint" }
  | { openDays: number; reason: "free" | "used_up" | "sign_in" | "unavailable" };

export type CountdownAccessDeps = {
  paywallActive: () => Promise<boolean>;
  entitlement: (userId: string) => Promise<Entitlement>;
  sprintSlugs: (userId: string) => Promise<string[]>;
  claim: (userId: string, key: string, limit: number) => Promise<ClaimStatus>;
  onError?: (error: unknown) => void;
};

/** One Countdown per employer and role, however it was opened (job card or tracker). */
export function countdownKey(company: string, title: string): string {
  const clean = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 120);
  return `${clean(company)}|${clean(title)}`;
}

export async function countdownAccess(
  input: { userId: string | null; key: string; companySlug: string | null; totalDays?: number },
  deps: CountdownAccessDeps,
): Promise<CountdownAccess> {
  try {
    if (!(await deps.paywallActive())) return { openDays: null, reason: "open" };
    if (!input.userId) return { openDays: PREVIEW_DAYS, reason: "sign_in" };

    const entitlement = await deps.entitlement(input.userId);
    if (entitlement.allowed && entitlement.limit === -1) return { openDays: null, reason: "pass" };
    if (entitlement.reason !== "ok" && entitlement.reason !== "limit_reached") {
      return { openDays: PREVIEW_DAYS, reason: "unavailable" };
    }
    if (input.companySlug && (await deps.sprintSlugs(input.userId)).includes(input.companySlug)) {
      return { openDays: null, reason: "sprint" };
    }
    // A plan no longer than the free days has nothing to lock, so it does not use up the free Countdown.
    if (input.totalDays !== undefined && input.totalDays <= FREE_OPEN_DAYS) return { openDays: null, reason: "open" };
    const claim = await deps.claim(input.userId, input.key, entitlement.limit);
    return claim === "limit"
      ? { openDays: PREVIEW_DAYS, reason: "used_up" }
      : { openDays: FREE_OPEN_DAYS, reason: "free" };
  } catch (error) {
    deps.onError?.(error);
    return { openDays: PREVIEW_DAYS, reason: "unavailable" };
  }
}
