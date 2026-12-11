/**
 * Route rules for authentication, shared by the proxy, server actions and
 * pages. Pure functions: no server-only or client-only imports.
 */
import { isLocale, type Locale } from "@/i18n/config";

/** First path segment after the locale that never requires a session. */
const PUBLIC_SEGMENTS = new Set(["sign-in"]);
/** Development-only tools (the style guide 404s in production anyway). */
const DEV_SEGMENTS = new Set(["design"]);

export function signInPath(locale: Locale): string {
  return `/${locale}/sign-in`;
}

export function homePath(locale: Locale): string {
  return `/${locale}`;
}

/** True for /{locale}/sign-in and, in development, /{locale}/design. */
export function isPublicPath(pathname: string): boolean {
  const segment = pathname.split("/")[2] ?? "";
  if (PUBLIC_SEGMENTS.has(segment)) return true;
  return process.env.NODE_ENV !== "production" && DEV_SEGMENTS.has(segment);
}

export function isSignInPath(pathname: string): boolean {
  return pathname.split("/")[2] === "sign-in";
}

/**
 * Validate a post-sign-in destination taken from the URL (`?next=`).
 * Only same-origin paths inside the app are allowed: `/en`, `/fr/letters/…`.
 * Anything else — absolute URLs, protocol-relative `//host`, backslashes,
 * query strings, the sign-in page itself — falls back to home.
 */
export function safeNextPath(next: unknown, locale: Locale): string {
  if (typeof next !== "string" || next.length > 512) return homePath(locale);
  if (!/^\/[a-z]{2}(\/[A-Za-z0-9_-]+)*\/?$/.test(next)) return homePath(locale);
  const segments = next.split("/");
  if (!isLocale(segments[1])) return homePath(locale);
  if (isSignInPath(next)) return homePath(locale);
  return next;
}
