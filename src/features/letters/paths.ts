import type { Locale } from "@/i18n/config";

export type LettersView = "received" | "sent" | "drafts";

export const lettersPath = (locale: Locale, view?: LettersView) =>
  `/${locale}/letters${view && view !== "received" ? `?view=${view}` : ""}`;
export const newLetterPath = (locale: Locale) => `/${locale}/letters/new`;
export const letterPath = (locale: Locale, id: string) => `/${locale}/letters/${id}`;
export const editLetterPath = (locale: Locale, id: string) => `/${locale}/letters/${id}/edit`;
