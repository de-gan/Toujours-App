/**
 * Formatting helpers usable on server and client.
 * Wrap the built-in Intl APIs so components never hand-format dates or numbers.
 */
import { intlLocale, type Locale } from "./config";

export type PluralForms = { one: string; other: string };

/** Fill `{name}` placeholders. Unknown placeholders are left as-is so they're visible in review. */
export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/** Choose a plural form with Intl.PluralRules and fill `{count}`. */
export function plural(forms: PluralForms, count: number, locale: Locale): string {
  const rule = new Intl.PluralRules(intlLocale[locale]).select(count);
  const template = rule === "one" ? forms.one : forms.other;
  return interpolate(template, { count: formatNumber(count, locale) });
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale[locale]).format(value);
}

const dateStyles = {
  /** "Tuesday 8 December" / "mardi 8 décembre" */
  day: { weekday: "long", day: "numeric", month: "long" },
  /** "8 December 2026" / "8 décembre 2026" */
  long: { day: "numeric", month: "long", year: "numeric" },
  /** "8 Dec" / "8 déc." */
  short: { day: "numeric", month: "short" },
  /** "21:40" */
  time: { hour: "2-digit", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof dateStyles;

export function formatDate(
  value: Date | string,
  locale: Locale,
  style: DateStyle = "long",
  timeZone?: string,
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(intlLocale[locale], { ...dateStyles[style], timeZone }).format(date);
}

/** "in 3 days" / "dans 3 jours", "yesterday" / "hier". */
export function formatRelativeDays(days: number, locale: Locale): string {
  return new Intl.RelativeTimeFormat(intlLocale[locale], { numeric: "auto" }).format(days, "day");
}

export type DayPart = "morning" | "afternoon" | "evening" | "night";

export function dayPart(date: Date): DayPart {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 23) return "evening";
  return "night";
}
