/**
 * Request proxy (Next.js 16's successor to middleware).
 *
 * 1. Locale: every page lives under /en or /fr. Requests without a prefix are
 *    redirected using the remembered choice, then the browser's languages.
 * 2. Session: refreshes Supabase auth cookies.
 *
 * Authorization is NOT done here. Server code checks the session, and RLS
 * enforces access to every row.
 */
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, isLocale, matchAcceptLanguage } from "@/i18n/config";
import { refreshSession } from "@/lib/supabase/proxy";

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

  const { response } = await refreshSession(request);

  // The URL is the source of truth; remember it for the next bare visit.
  if (request.cookies.get(LOCALE_COOKIE)?.value !== firstSegment) {
    response.cookies.set(LOCALE_COOKIE, firstSegment, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "lax",
    });
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except Next internals, metadata routes and files with an extension.
    "/((?!_next/|api/|manifest.webmanifest|icons/|.*\\.[\\w]+$).*)",
  ],
};
