/** Edge-safe pieces of the device limit, shared with middleware. */
export const DEVICE_COOKIE = "wg_did";
export const DEVICE_COOKIE_DAYS = 365;
const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isDeviceId = (value: string | undefined): value is string => Boolean(value && DEVICE_ID.test(value));

/** Paths where the cookie is set: only places that open paid or limited content. */
export function needsDeviceCookie(pathname: string): boolean {
  return /^\/(interview-vault|prep-pack|api\/questions|api\/prep-pack|api\/devices)(\/|$)/.test(pathname);
}
