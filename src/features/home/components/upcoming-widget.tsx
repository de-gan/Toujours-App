"use client";

/**
 * Upcoming, as its own Home widget: the next dates on the calendar. With
 * the calendar widget on Home, choosing one opens its day there; without
 * it, an event or countdown opens in its form, and a letter, present or
 * anniversary opens where it lives.
 *
 * Read from the same calendar data as the calendar widget (one read per
 * page, React cache on the server), and re-read when either of you changes
 * an event (Realtime on events).
 */
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import type { People } from "@/features/together/components/people";
import { useI18n } from "@/i18n/client";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { upcoming, type Occurrence } from "../calendar";
import { focusOnCalendar, useCalendarShown } from "../calendar-focus";
import { UPCOMING_MAX } from "../constants";
import type { CalendarData } from "../types";
import { occurrenceHref } from "./calendar-day";
import { CalendarUpcoming } from "./calendar-upcoming";
import { CardTitle, cardSurface } from "./dashboard-card";
import { useCalendarDialogs } from "./shared-calendar";

const TABLES = ["events"] as const;

export function UpcomingWidget({
  data,
  timeZone,
  spaceId,
  people,
}: {
  data: CalendarData;
  timeZone: string | null;
  spaceId: string;
  people: People;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const zone = useTimeZone(timeZone);
  const now = useNow(60_000, data.checkedAt);
  const calendarShown = useCalendarShown();
  const { edit, dialogs } = useCalendarDialogs(zone);

  const ids = useMemo(() => data.events.map((event) => event.id), [data.events]);
  useLiveRefresh("upcoming", spaceId, TABLES, ids);
  const items = useMemo(() => upcoming(data, now, zone, UPCOMING_MAX), [data, now, zone]);

  const open = (o: Occurrence) => {
    if (focusOnCalendar(o)) return;
    if (o.item.kind === "event") return edit(o.item.event);
    const href = occurrenceHref(o, locale);
    if (href) router.push(href);
  };
  const canOpen = (o: Occurrence) => calendarShown || o.item.kind === "event" || occurrenceHref(o, locale) !== null;

  return (
    <section aria-labelledby="home-upcoming" className={cardSurface + " h-full"}>
      <CardTitle id="home-upcoming">{t.home.calendar.upcoming}</CardTitle>
      <CalendarUpcoming items={items} now={now} people={people} onOpen={open} canOpen={canOpen} />
      {dialogs}
    </section>
  );
}
