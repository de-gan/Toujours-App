import type { Locale } from "@/i18n/config";

export const homePath = (locale: Locale) => `/${locale}` as const;
/** Together, optionally at one of its experiences. */
export const togetherPath = (locale: Locale, at?: "connection" | "check-in" | "cards" | "bucket") =>
  at ? (`/${locale}/together#${at}` as const) : (`/${locale}/together` as const);
export const settingsPath = (locale: Locale) => `/${locale}/settings` as const;
export const memoriesPath = (locale: Locale) => `/${locale}/canvas` as const;
