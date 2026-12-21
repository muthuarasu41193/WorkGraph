/**
 * The Countdown paywall and Company Sprint checkout stay off until COUNTDOWN_PAYWALL_ENABLED=true
 * (server only). Access already paid for is honoured whether the switch is on or off.
 */
export function countdownPaywallEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.COUNTDOWN_PAYWALL_ENABLED?.trim().toLowerCase() === "true";
}
