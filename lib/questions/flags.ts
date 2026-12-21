/**
 * The public debrief form and "I got this too" stay closed until a lawyer has reviewed the
 * terms. Set QUESTION_CONTRIBUTIONS_ENABLED=true (server only) to open them.
 */
export function contributionsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.QUESTION_CONTRIBUTIONS_ENABLED?.trim().toLowerCase() === "true";
}
