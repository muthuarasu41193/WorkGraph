/**
 * Edge helper: signed-out visitors get a true 404 for /admin pages. This only looks at
 * whether a session user exists. It never replaces the real server check (requireStaff*).
 */
export function isAdminPagePath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export function hideAdminFromSignedOut(pathname: string, hasSessionUser: boolean): boolean {
  return isAdminPagePath(pathname) && !hasSessionUser;
}
