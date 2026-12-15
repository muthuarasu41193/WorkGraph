import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { formatUtcResetDate } from "@/lib/subscription/limit-notice";
import type { Entitlement } from "@/lib/subscription/entitlements";

type Style = "plain" | "ok";

function sentence(entitlement: Entitlement): string {
  const reset = entitlement.resetsAt ? ` It resets on ${formatUtcResetDate(entitlement.resetsAt)}.` : "";
  return `You have reached your limit for this feature (${entitlement.limit}).${reset}`;
}

/** 402 with the same shape the cover letter route uses, plus a readable `message`. 503 when the check itself failed. */
export function aiLimitResponse(entitlement: Entitlement, style: Style = "plain"): NextResponse {
  const extra = style === "ok" ? { ok: false } : {};
  if (entitlement.reason === "limit_reached") {
    return NextResponse.json(
      {
        ...extra,
        error: "limit_reached",
        message: sentence(entitlement),
        used: entitlement.used,
        limit: entitlement.limit,
        resetsAt: entitlement.resetsAt,
        upgradeUrl: "/pricing",
      },
      { status: 402 },
    );
  }
  return NextResponse.json(
    { ...extra, error: "This feature is not available right now. Please try again." },
    { status: 503 },
  );
}

const BURST_LIMIT = 10;
const BURST_WINDOW_MS = 60_000;

/**
 * First, cheap guard: at most ten calls a minute per user and feature on one server instance.
 * The database limit is the real one; this stops a script before it reaches the database.
 */
export function aiBurstGuard(userId: string, feature: string, style: Style = "plain"): NextResponse | null {
  const result = checkRateLimit(`ai:${feature}:${userId}`, { limit: BURST_LIMIT, windowMs: BURST_WINDOW_MS });
  if (result.allowed) return null;
  const extra = style === "ok" ? { ok: false } : {};
  return NextResponse.json(
    { ...extra, error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSec) } },
  );
}
