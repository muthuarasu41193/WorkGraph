/**
 * POST handlers for the waitlist and the contact form. Order: same origin, rate limit,
 * validation, then one database function. Success is only reported when the row was kept.
 */
import { NextResponse } from "next/server";
import { z } from "zod";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { CONTACT_SUBJECTS } from "@/lib/constants";
import { checkRateLimit, clientIp } from "@/lib/hidden-opportunities/rate-limit";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import type { Rpc, RpcResult } from "@/lib/questions/contribute-store";
import { logRouteError } from "@/lib/security/log";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

const WAITLIST_DAILY_CAP = 500;
const CONTACT_DAILY_CAP = 100;
const RATE = { limit: 5, windowMs: 10 * 60_000 };
const FALLBACK = "Email hello@getworkgraph.com instead.";

/** Calls a database function with the service role. "missing": the SQL has not been run. */
const intakeRpc: Rpc = async (fn, args) => {
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: "missing" };
  const { data, error } = await admin.rpc(fn, args);
  if (!error) return data as RpcResult;
  if (isMissingRelationError(error)) return { status: "missing" };
  // The code only: a database message could repeat what the visitor typed.
  console.error(`[intake/${fn}] ${error.code || "unknown_error"}`);
  return { status: "error" };
};

export type IntakeDeps = {
  rpc?: Rpc;
  rateLimit?: typeof checkRateLimit;
};

const email = z
  .string({ required_error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .max(254, "Enter a valid email address.")
  .email("Enter a valid email address.");

const waitlistSchema = z.object({ email });

const subjects = CONTACT_SUBJECTS.map((option) => option.value) as [string, ...string[]];

const contactSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(100, "That name is too long."),
  email,
  subject: z.enum(subjects, { errorMap: () => ({ message: "Please select a subject." }) }),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters.")
    .max(4000, "Message must be at most 4000 characters."),
  joinWaitlist: z.boolean().optional(),
});

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const fail = (status: number, error: string) => answer({ ok: false, error }, status);

async function handle<T>(
  request: Request,
  deps: IntakeDeps,
  scope: "waitlist" | "contact",
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  save: (rpc: Rpc, input: T) => ReturnType<Rpc>,
): Promise<NextResponse> {
  const notSaved = scope === "waitlist" ? "Your email was not saved." : "Your message was not saved.";
  try {
    if (!isSameOrigin(request)) return fail(403, "Not allowed.");
    const rate = (deps.rateLimit ?? checkRateLimit)(`${scope}:${clientIp(request)}`, RATE);
    if (!rate.allowed) return fail(429, "Too many requests. Wait a few minutes and try again.");

    const body: unknown = await request.json().catch(() => null);
    // A field people never see. Only a script fills it, and it is told all went well.
    if ((body as { website?: unknown } | null)?.website) return answer({ ok: true }, 200);
    const parsed = schema.safeParse(body ?? {});
    if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Check the form.");

    const { status } = await save(deps.rpc ?? intakeRpc, parsed.data);
    if (status === "ok") return answer({ ok: true }, 200);
    const code = status === "full" ? 429 : status === "missing" ? 503 : 500;
    return fail(code, `${notSaved} ${FALLBACK}`);
  } catch (error) {
    logRouteError(scope, error);
    return fail(500, `${notSaved} ${FALLBACK}`);
  }
}

export function handleWaitlist(request: Request, deps: IntakeDeps = {}) {
  return handle(request, deps, "waitlist", waitlistSchema, (rpc, input) =>
    rpc("join_waitlist", { p_email: input.email, p_source: "waitlist", p_daily_cap: WAITLIST_DAILY_CAP }),
  );
}

export function handleContact(request: Request, deps: IntakeDeps = {}) {
  return handle(request, deps, "contact", contactSchema, (rpc, input) =>
    rpc("save_contact_message", {
      p_name: input.name,
      p_email: input.email,
      p_subject: input.subject,
      p_message: input.message,
      p_join: input.joinWaitlist ?? false,
      p_daily_cap: CONTACT_DAILY_CAP,
    }),
  );
}
