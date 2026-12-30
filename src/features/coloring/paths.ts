import type { Locale } from "@/i18n/config";

export const coloringPath = (locale: Locale) => `/${locale}/coloring` as const;
export const creationsPath = (locale: Locale) => `/${locale}/coloring/creations` as const;
export const createPath = (locale: Locale) => `/${locale}/coloring/create` as const;
export const workPath = (locale: Locale, id: string) => `/${locale}/coloring/${id}` as const;
