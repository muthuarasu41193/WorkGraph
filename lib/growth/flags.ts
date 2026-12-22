/**
 * Every Phase 5 feature starts closed. Set the variable to "true" in Vercel (server only) to open it.
 * An unset or any other value keeps it closed, so deploying this code changes nothing for anyone.
 */
type Env = Record<string, string | undefined>;

const on = (value: string | undefined) => value?.trim().toLowerCase() === "true";

/** Reminder emails: consent form, unsubscribe page and the daily sender. */
export const remindersEnabled = (env: Env = process.env) => on(env.REMINDER_EMAILS_ENABLED);

/** Campus ambassador applications and referral links. */
export const ambassadorsEnabled = (env: Env = process.env) => on(env.AMBASSADORS_ENABLED);

/** The limit on browsers per account. */
export const deviceLimitsEnabled = (env: Env = process.env) => on(env.DEVICE_LIMITS_ENABLED);

export const DEFAULT_DEVICE_LIMIT = 5;

/** Browsers one account may use within 30 days. DEVICE_LIMIT overrides it, between 2 and 10. */
export function deviceLimit(env: Env = process.env): number {
  const value = Number.parseInt(env.DEVICE_LIMIT?.trim() ?? "", 10);
  return Number.isInteger(value) && value >= 2 && value <= 10 ? value : DEFAULT_DEVICE_LIMIT;
}
