/**
 * The rules behind the seller page route. The route resolves who is asking;
 * nothing here takes an identity from the request body.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { logRouteError } from "../security/log";

import { cleanDisplayName, displayNameProblem } from "./display-name";
import { saveSellerProfile } from "./seller-profile-store";

type Result = { status: number; body: Record<string, unknown> };

const reply = (status: number, error: string): Result => ({ status, body: { ok: false, error } });
const UNAVAILABLE = "Seller pages are not available right now. Try again later.";

const schema = z.object({ displayName: z.string().max(200), showPage: z.boolean() });

export async function handleSaveSellerProfile(input: {
  userId: string | null;
  body: unknown;
  db: SupabaseClient | null;
  rateLimit: (key: string) => { allowed: boolean };
}): Promise<Result> {
  if (!input.userId) return reply(401, "Sign in again to continue.");
  if (!input.rateLimit(`vault-seller-profile:${input.userId}`).allowed) {
    return reply(429, "Too many tries. Wait a few minutes and save again.");
  }
  const parsed = schema.safeParse(input.body);
  if (!parsed.success) return reply(400, "Check the name and try again.");

  const { showPage } = parsed.data;
  const blank = !parsed.data.displayName.trim();
  if (blank && showPage) return reply(400, "Enter the name to show on your page.");
  // The raw text, so hidden characters are refused rather than tidied away.
  const problem = blank ? null : displayNameProblem(parsed.data.displayName);
  if (problem) return reply(400, problem);

  const displayName = blank ? "" : cleanDisplayName(parsed.data.displayName);
  if (!input.db) return reply(503, UNAVAILABLE);
  let publicId: string | null;
  try {
    publicId = await saveSellerProfile(input.db, input.userId, { displayName, showPage });
  } catch (error) {
    logRouteError("vault/seller-profile", error);
    return reply(503, UNAVAILABLE);
  }
  return { status: 200, body: { ok: true, displayName, showPage, publicId } };
}
