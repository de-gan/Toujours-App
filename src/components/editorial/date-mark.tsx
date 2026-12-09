import { intlLocale, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

/**
 * Dates set as typography: a large hairline numeral for the day, with the
 * weekday in italic serif and month/year in small Manrope beside it.
 *
 *   08   mardi
 *        décembre 2026
 *
 * Pass the stored timezone (events.timezone) when there is one, so both
 * partners see the date where it happens. Server-safe when given a fixed date;
 * for "today", render <TodayDate> (client) instead.
 */
export function DateMark({
  date,
  locale,
  timeZone,
  size = "md",
  className,
}: {
  date: Date | string;
  locale: Locale;
  timeZone?: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const value = typeof date === "string" ? new Date(date) : date;
  const tag = intlLocale[locale];
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag, { ...options, timeZone }).format(value);

  const day = part({ day: "2-digit" });
  const weekday = part({ weekday: "long" });
  const monthYear = part({ month: "long", year: "numeric" });

  return (
    <time
      dateTime={value.toISOString()}
      className={cn("inline-flex items-end gap-4", className)}
      aria-label={part({ weekday: "long", day: "numeric", month: "long", year: "numeric" })}
    >
      <span
        aria-hidden
        className={cn("type-numeral text-ink", size === "lg" ? "text-[clamp(5rem,4rem+5vw,9rem)]" : "text-[4.5rem]")}
      >
        {day}
      </span>
      <span aria-hidden className="flex flex-col gap-1 pb-1.5">
        <span className="font-serif text-subheading leading-none text-ink italic">{weekday}</span>
        <span className="type-label text-ink-soft">{monthYear}</span>
      </span>
    </time>
  );
}
