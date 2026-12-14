"use client";

/**
 * How the calendar words an occurrence, in the reader's language: its
 * title, its kind ("Date night", "Letter"), when it happens (in the place it
 * happens, for events), who added it, and how far off it is.
 */
import { daysToGo, daysUntil } from "@/features/countdowns/time";
import type { People } from "@/features/together/components/people";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate, plural } from "@/i18n/format";
import type { Occurrence } from "../calendar";
import { zoneCity } from "../time";

/** A plain day ("YYYY-MM-DD") as a Date to format in UTC: no zone can move it. */
export const dayAsDate = (day: string) => new Date(`${day}T12:00:00Z`);

export function useCalendarText(people: People) {
  const { t, locale } = useI18n();
  const tc = t.home.calendar;
  const someone = t.surprises.partner;

  const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale[locale], { ...options, timeZone: "UTC" }).format(dayAsDate(day));

  const title = (o: Occurrence): string => {
    switch (o.item.kind) {
      case "event":
        return o.item.event.title;
      case "anniversary":
        return tc.anniversary;
      case "sealedLetter":
        return interpolate(tc.sealedLetter, { name: o.item.authorName ?? someone });
      case "letterOut":
        return interpolate(tc.letterOut, { name: o.item.recipientName ?? someone });
      case "present":
        return o.item.label ? interpolate(tc.presentNamed, { label: o.item.label }) : tc.present;
    }
  };

  const kind = (o: Occurrence): string => {
    switch (o.item.kind) {
      case "event":
        return [t.home.types[o.item.event.type], o.item.event.countdown ? tc.countdown : null].filter(Boolean).join(" · ");
      case "anniversary":
        return plural(tc.anniversaryYears, o.item.years, locale);
      case "present":
        return tc.presentKind;
      default:
        return tc.letter;
    }
  };

  /** "All day", "18:30 – 20:00 in Paris", with "Until 20 December" for one that lasts. */
  const when = (o: Occurrence): string => {
    const time = (iso: string) => formatDate(iso, locale, "time", o.zone);
    const lasts = o.lastDay !== o.firstDay;
    let clock: string | null = o.allDay ? (lasts ? null : tc.allDay) : time(o.startAt);
    if (clock && !o.allDay && o.endAt && !lasts) {
      clock = interpolate(tc.timeRange, { start: clock, end: time(o.endAt) });
    }
    if (clock && !o.allDay && o.item.kind === "event") {
      clock = interpolate(t.countdowns.inCity, { time: clock, city: zoneCity(o.zone) });
    }
    const until = lasts ? interpolate(tc.until, { date: formatDay(o.lastDay, { day: "numeric", month: "long" }) }) : null;
    return [clock, until].filter(Boolean).join(" · ");
  };

  const addedBy = (createdBy: string): string =>
    createdBy === people.me.id
      ? tc.addedByYou
      : interpolate(tc.addedBy, { name: people.partner?.id === createdBy ? people.partner.name : t.common.formerMember });

  /** "Today", "Tomorrow", "12 days to go", or "Happening now" for one under way. */
  const relative = (o: Occurrence, now: number): string => {
    if (Date.parse(o.startAt) <= now && o.lastDay !== o.firstDay) return t.countdowns.ongoing;
    const days = daysUntil(o.startAt, o.zone, now);
    if (days <= 0) return t.countdowns.today;
    if (days === 1) return t.countdowns.tomorrow;
    return plural(t.countdowns.daysLeft, daysToGo(o.startAt, now), locale);
  };

  return { title, kind, when, addedBy, relative, formatDay };
}
