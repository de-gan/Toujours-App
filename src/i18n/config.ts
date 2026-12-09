/**
 * Locale configuration shared by the proxy, server and client code.
 * Must stay free of server-only or client-only imports.
 */
export const locales = ["en", "fr"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

/** Remembers the last language the person chose. Mirrors profiles.preferred_language once signed in. */
export const LOCALE_COOKIE = "toujours-locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** BCP 47 tag used for Intl formatting. */
export const intlLocale: Record<Locale, string> = {
  en: "en-GB",
  fr: "fr-FR",
};

/**
 * Pick a supported locale from an Accept-Language header.
 * Deliberately small: two locales don't justify a negotiation library.
 */
export function matchAcceptLanguage(header: string | null): Locale {
  if (!header) return defaultLocale;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { base: tag.toLowerCase().split("-")[0], q: q ? Number(q.split("=")[1]) : 1 };
    })
    .filter((entry) => !Number.isNaN(entry.q))
    .sort((a, b) => b.q - a.q);
  const match = ranked.find((entry) => isLocale(entry.base))?.base;
  return isLocale(match) ? match : defaultLocale;
}

/** Replace the locale prefix of a pathname, e.g. /en/letters → /fr/letters. */
export function switchLocalePath(pathname: string, next: Locale): string {
  const segments = pathname.split("/");
  if (isLocale(segments[1])) {
    segments[1] = next;
    return segments.join("/") || `/${next}`;
  }
  return `/${next}${pathname === "/" ? "" : pathname}`;
}
