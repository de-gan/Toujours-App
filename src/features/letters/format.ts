/**
 * Display helpers shared by the server pages and client components.
 * Pure: no React, no server-only imports.
 */
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { formatDate } from "@/i18n/format";
import { isCategoryFor, type LetterType } from "./constants";
import type { LetterSummary } from "./types";

type Letters = Dictionary["letters"];

export function categoryLabel(t: Letters, type: LetterType, category: string | null): string | null {
  return category && isCategoryFor(type, category) ? t.categories[category] : null;
}

/**
 * What a letter is called in a list: its title when the viewer may see it,
 * otherwise its occasion, otherwise its kind. Never invents words for it.
 */
export function letterLabel(t: Letters, letter: Pick<LetterSummary, "title" | "type" | "category">): string {
  return letter.title?.trim() || categoryLabel(t, letter.type, letter.category) || t.types[letter.type];
}

/** "24 December 2026, 09:00" / "24 décembre 2026, 09:00", in the given time zone. */
export function formatMoment(iso: string, locale: Locale, timeZone?: string): string {
  return `${formatDate(iso, locale, "long", timeZone)}, ${formatDate(iso, locale, "time", timeZone)}`;
}

/** "24 Dec" / "24 déc." */
export const formatDay = (iso: string, locale: Locale, timeZone?: string) => formatDate(iso, locale, "short", timeZone);

/** Value for <input type="datetime-local">: the wall-clock time of `iso` in `timeZone`. */
export function toLocalInput(iso: string | null, timeZone?: string): string {
  if (!iso) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** ISO instant from a datetime-local value, read in the browser's own time zone. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
