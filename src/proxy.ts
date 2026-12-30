/**
 * Request proxy (Next.js 16's successor to middleware).
 *
 * 1. Locale: every page lives under /en or /fr. Requests without a prefix are
 *    redirected using the remembered choice, then the browser's languages.
 * 2. Session: refreshes Supabase auth cookies.
 * 3. Optimistic routing: signed-out visitors are sent to sign-in, and
 *    signed-in visitors skip it. This is for convenience only.
 * 4. Shell: the iOS app leaves Surprises out, so its pages lead Home there.
 *
 * Authorization is NOT done here. The (space) layout checks membership
 * through the data access layer, and RLS enforces access to every row.
 */
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, isLocale, matchAcceptLanguage } from "@/i18n/config";
import { refreshSession } from "@/lib/supabase/proxy";
import { homePath, isPublicPath, isSignInPath, signInPath } from "@/features/auth/paths";
import { isSurprisesPath } from "@/features/surprises/paths";
import { shellCapabilities, shellFromUserAgent } from "@/lib/native/platform";

const ONE_YEAR = 60 * 60 * 24 * 365;

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const firstSegment = pathname.split("/")[1];

  if (!isLocale(firstSegment)) {
    const remembered = request.cookies.get(LOCALE_COOKIE)?.value;
    const locale = isLocale(remembered)
      ? remembered
      : matchAcceptLanguage(request.headers.get("accept-language"));
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    url.search = search;
    return NextResponse.redirect(url);
  }

  const locale = firstSegment;
  const { response, userId } = await refreshSession(request);

  const { surprises } = shellCapabilities(shellFromUserAgent(request.headers.get("user-agent")));

  let result: NextResponse = response;
  if (!surprises && isSurprisesPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = homePath(locale);
    url.search = "";
    result = redirectWithCookies(url, response);
  } else if (!userId && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = signInPath(locale);
    url.search = "";
    if (pathname !== homePath(locale)) url.searchParams.set("next", pathname);
    result = redirectWithCookies(url, response);
  } else if (userId && isSignInPath(pathname) && !request.nextUrl.searchParams.has("reason")) {
    // `reason` (signed out, no access) is shown even with a stale session.
    const url = request.nextUrl.clone();
    url.pathname = homePath(locale);
    url.search = "";
    result = redirectWithCookies(url, response);
  }

  // The URL is the source of truth; remember it for the next bare visit.
  if (request.cookies.get(LOCALE_COOKIE)?.value !== firstSegment) {
    result.cookies.set(LOCALE_COOKIE, firstSegment, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "lax",
    });
  }

  return result;
}

/** A redirect that keeps any refreshed session cookies. */
function redirectWithCookies(url: URL, from: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}

export const config = {
  matcher: [
    // Everything except Next internals, metadata routes and files with an extension.
    "/((?!_next/|api/|manifest.webmanifest|icons/|.*\\.[\\w]+$).*)",
  ],
};
