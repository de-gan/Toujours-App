import { intlLocale, type Locale } from "@/i18n/config";
import type { MemberName, MemoryView } from "../types";

type Translatable = Pick<MemoryView, "title" | "caption" | "sourceLocale" | "translations">;

export type MemoryText = {
  title: string | null;
  caption: string | null;
  /** Language of the text shown, for the `lang` attribute. */
  lang: Locale | undefined;
  /** The original's language when a translation is shown, otherwise null. */
  translatedFrom: Locale | null;
  machine: boolean;
};

const hasText = (memory: Translatable) => Boolean(memory.title || memory.caption);

/**
 * The title and caption to show a reader: the current translation into their
 * language when there is one (unless they asked for the original), otherwise
 * the author's original.
 */
export function memoryText(memory: Translatable, locale: Locale, showOriginal = false): MemoryText {
  const original: MemoryText = {
    title: memory.title,
    caption: memory.caption,
    lang: memory.sourceLocale ?? undefined,
    translatedFrom: null,
    machine: false,
  };
  const translation = memory.translations[locale];
  if (showOriginal || !translation || memory.sourceLocale === locale) return original;
  // A "translation" identical to the original means it was already in this language.
  if (translation.title === memory.title && translation.caption === memory.caption) return { ...original, lang: locale };
  return {
    title: memory.title ? (translation.title ?? memory.title) : null,
    caption: memory.caption ? (translation.caption ?? memory.caption) : null,
    lang: locale,
    translatedFrom: memory.sourceLocale ?? (locale === "en" ? "fr" : "en"),
    machine: translation.machine,
  };
}

/** True when the reader's language has no current version of this memory's text. */
export function needsTranslation(memory: Translatable, locale: Locale): boolean {
  return hasText(memory) && memory.sourceLocale !== locale && !memory.translations[locale];
}

/** The day a memory belongs to: its event date, or the day it was added. */
export function memoryDay(memory: Pick<MemoryView, "eventDate" | "createdAt">): string {
  return memory.eventDate ?? memory.createdAt.slice(0, 10);
}

/** Dates are calendar days, so format them in UTC to avoid shifting a day. */
export function formatDay(day: string, locale: Locale, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(intlLocale[locale], { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

export function monthKey(memory: Pick<MemoryView, "eventDate" | "createdAt">): string {
  return memoryDay(memory).slice(0, 7);
}

export function monthLabel(key: string, locale: Locale): string {
  return formatDay(`${key}-01`, locale, { month: "long", year: "numeric" });
}

/** Consecutive runs of memories that share a month, keeping list order. */
export function groupByMonth<T extends Pick<MemoryView, "eventDate" | "createdAt">>(items: readonly T[]) {
  const groups: { key: string; items: T[] }[] = [];
  for (const item of items) {
    const key = monthKey(item);
    const last = groups.at(-1);
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

export function authorOf(memory: Pick<MemoryView, "createdBy" | "mine">, members: readonly MemberName[]) {
  return members.find((member) => member.id === memory.createdBy);
}

/** Height over width; unknown proportions are treated as 4:5, a common portrait. */
export function aspectOf(memory: Pick<MemoryView, "width" | "height">): number {
  return memory.width && memory.height ? memory.height / memory.width : 1.25;
}
