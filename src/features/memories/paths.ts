import type { Locale } from "@/i18n/config";

export const memoriesPath = (locale: Locale) => `/${locale}/memories`;
export const newMemoriesPath = (locale: Locale, albumId?: string) =>
  `/${locale}/memories/new${albumId ? `?album=${albumId}` : ""}`;
export const albumPath = (locale: Locale, id: string) => `/${locale}/memories/albums/${id}`;
