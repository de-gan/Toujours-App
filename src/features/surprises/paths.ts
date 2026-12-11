import type { Locale } from "@/i18n/config";

export const surprisesPath = (locale: Locale) => `/${locale}/surprises` as const;
export const managePath = (locale: Locale) => `/${locale}/surprises/manage` as const;
export const presentEditorPath = (locale: Locale, id: string) => `/${locale}/surprises/manage/${id}` as const;
