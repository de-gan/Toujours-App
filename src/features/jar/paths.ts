import type { Locale } from "@/i18n/config";

export type NotesView = "found" | "left";

export const notesPath = (locale: Locale, view: NotesView = "found") =>
  `/${locale}/letters/notes${view === "found" ? "" : `?view=${view}`}` as const;
