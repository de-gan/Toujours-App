import type { Locale } from "@/i18n/config";

export const homePath = (locale: Locale) => `/${locale}` as const;
export const togetherPath = (locale: Locale) => `/${locale}/together` as const;
export const memoriesPath = (locale: Locale) => `/${locale}/canvas` as const;
