/** Campus ambassadors: codes, the application, and the referral cookie. No money moves here. */
import { randomInt } from "node:crypto";

import { z } from "zod";

/** No 0, O, 1, I or L, so a code read aloud or from a poster is typed right. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_PATTERN = /^[A-Z0-9]{8}$/;
export const REFERRAL_COOKIE = "wg_ref";
export const REFERRAL_COOKIE_DAYS = 30;
/** A link only counts for accounts made in the last week, so an old account cannot be claimed. */
export const CLAIM_WINDOW_DAYS = 7;

export function newAmbassadorCode(): string {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

/** Plain text, no links or markup characters: the name is shown to staff and nowhere else. */
export const applicationSchema = z
  .object({
    college: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[\p{L}\p{N} .,&'()\-]+$/u, "Use letters, numbers and basic punctuation only."),
    agreed: z.literal(true),
  })
  .strict();

export const decisionSchema = z
  .object({ userId: z.string().uuid(), decision: z.enum(["approved", "rejected"]) })
  .strict();

export type AmbassadorStatus = "pending" | "approved" | "rejected";
export type AmbassadorRow = { userId: string; code: string; college: string; status: AmbassadorStatus; referrals: number };

export function referralPath(code: string): string {
  return `/r/${code}`;
}
