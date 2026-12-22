import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hideAdminFromSignedOut } from "./lib/admin/edge";
import { DEVICE_COOKIE, DEVICE_COOKIE_DAYS, isDeviceId, needsDeviceCookie } from "./lib/growth/device-cookie";
import { resolveCanonicalHostRedirect } from "./lib/site-url";

const AUTH_PROVIDER = (
  process.env.NEXT_PUBLIC_AUTH_PROVIDER ??
  process.env.AUTH_PROVIDER ??
  "supabase"
).toLowerCase();

function supabaseEnvReady(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  );
}

function canonicalHostRedirect(request: NextRequest): NextResponse | null {
  const target = resolveCanonicalHostRedirect({
    hostHeader: request.headers.get("host"),
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    vercelEnv: process.env.VERCEL_ENV,
  });
  if (!target) return null;
  return NextResponse.redirect(target, 308);
}

/**
 * Refreshes auth cookies (Supabase by default; SuperTokens only without Supabase keys).
 */
export async function middleware(request: NextRequest) {
  const hostRedirect = canonicalHostRedirect(request);
  if (hostRedirect) return hostRedirect;

  if (!supabaseEnvReady() && AUTH_PROVIDER === "supertokens") {
    const uri = process.env.SUPERTOKENS_CONNECTION_URI?.trim();
    if (!uri) return NextResponse.next({ request });

    try {
      const { initSuperTokensBackend } = await import("./lib/supertokens/backend");
      if (!initSuperTokensBackend()) return NextResponse.next({ request });
      const { withSession } = await import("supertokens-node/nextjs");
      return withSession(
        request,
        async () => NextResponse.next({ request }),
        { sessionRequired: false },
      );
    } catch {
      return NextResponse.next({ request });
    }
  }

  // Device limit (off by default): give a browser a random id the first time it opens paid pages.
  const newDeviceId =
    process.env.DEVICE_LIMITS_ENABLED?.trim().toLowerCase() === "true" &&
    needsDeviceCookie(request.nextUrl.pathname) &&
    request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-")) &&
    !isDeviceId(request.cookies.get(DEVICE_COOKIE)?.value)
      ? crypto.randomUUID()
      : null;
  // Only signed-in browsers (an auth cookie is present) get an id; one minted now is not counted yet.

  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data } = await supabase.auth.getUser();

  // Signed-out visitors get a true 404 for admin pages (the page-level not-found streams as 200
  // because of app/loading.tsx). This is cosmetic only: the real staff check stays on every page.
  if (hideAdminFromSignedOut(request.nextUrl.pathname, Boolean(data?.user))) {
    return NextResponse.rewrite(new URL("/_admin-not-found", request.url));
  }

  if (newDeviceId) {
    supabaseResponse.cookies.set(DEVICE_COOKIE, newDeviceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DEVICE_COOKIE_DAYS * 86_400,
    });
  }
  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
