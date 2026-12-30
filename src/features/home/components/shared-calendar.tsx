"use client";

/**
 * The shared calendar on Home: the month, and the chosen day beside it (or
 * below it, in a narrower widget: container queries). Both of you add,
 * change and delete events (the database enforces who may); countdowns are
 * events too and open their own form. Your anniversary, sealed letters,
 * your letters on their way and presents that unlock have their day here as
 * well, as far as you may know of them. What's coming up is its own widget
 * (UpcomingWidget); choosing a date there opens its day here.
 *
 * The whole calendar is read once (loadCalendar), so months change at once;
 * it is re-read when either of you changes an event (Realtime on events).
 */
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { CountdownDialog } from "@/features/countdowns/components/countdown-dialog";
import type { CountdownView } from "@/features/countdowns/types";
import type { People } from "@/features/together/components/people";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { useI18n } from "@/i18n/client";
import { listenForCalendarFocus } from "../calendar-focus";
import { byDay, monthGrid, monthOf, occurrencesBetween, todayIn, type Occurrence } from "../calendar";
import type { CalendarData, EventView } from "../types";
import { CardTitle, cardSurface } from "./dashboard-card";
import { CalendarDay } from "./calendar-day";
import { CalendarMonth } from "./calendar-month";
import { EventDialog } from "./event-dialog";
import { cn } from "@/lib/utils";

const TABLES = ["events"] as const;

type DialogState =
  | { key: number; kind: "event"; event: EventView | null; date: string }
  | { key: number; kind: "countdown"; countdown: CountdownView };

export function SharedCalendar({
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
  const { t } = useI18n();
  const zone = useTimeZone(timeZone);
  const now = useNow(60_000, data.checkedAt);
  const today = todayIn(now, zone);

  // Until you choose, the calendar follows today (which the browser's zone may move after hydration).
  const [chosenMonth, setMonth] = useState<string | null>(null);
  const [chosen, setSelected] = useState<string | null>(null);
  const month = chosenMonth ?? monthOf(today);
  const selected = chosen ?? today;
  const [focused, setFocused] = useState<string | null>(null);
  const { addOn, edit, dialogs } = useCalendarDialogs(zone);
  const dayRef = useRef<HTMLElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  const ids = useMemo(() => data.events.map((event) => event.id), [data.events]);
  useLiveRefresh("calendar", spaceId, TABLES, ids);

  const days = useMemo(() => monthGrid(month), [month]);
  const from = days[0];
  const to = days[days.length - 1];
  const shown = useMemo(() => byDay(occurrencesBetween(data, from, to, zone), from, to), [data, from, to, zone]);
  // The chosen day may lie outside the month shown (chosen from Upcoming, then the month changed).
  const selectedItems = useMemo(
    () =>
      selected >= from && selected <= to
        ? (shown.get(selected) ?? [])
        : (byDay(occurrencesBetween(data, selected, selected, zone), selected, selected).get(selected) ?? []),
    [data, selected, from, to, shown, zone],
  );

  const select = (day: string) => {
    setSelected(day);
    setFocused(null);
  };
  const pick = (day: string) => {
    select(day);
    if (!(shown.get(day)?.length ?? 0)) addOn(day);
  };
  const changeMonth = (target: string) => {
    setMonth(target);
    if (monthOf(selected) !== target) setSelected(target === monthOf(today) ? today : `${target}-01`);
    setFocused(null);
  };
  // A date chosen in Upcoming: its month and day, the item marked, the calendar in view.
  const reveal = useEffectEvent((o: Occurrence) => {
    setMonth(monthOf(o.firstDay));
    setSelected(o.firstDay);
    setFocused(o.key);
    requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
      dayRef.current?.focus({ preventScroll: true });
    });
  });
  useEffect(() => listenForCalendarFocus((o) => reveal(o)), []);

  return (
    <section ref={sectionRef} aria-labelledby="home-calendar" className={cn(cardSurface, "h-full scroll-mt-24")}>
      <CardTitle id="home-calendar">{t.home.calendar.title}</CardTitle>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 @4xl:grid-cols-12 @4xl:gap-10">
        {/* The days use the whole width of a narrow card: seven to a row need the room. */}
        <div className="@max-md:-mx-2 @4xl:col-span-8">
          <CalendarMonth
            month={month}
            days={days}
            byDay={shown}
            today={today}
            selected={selected}
            people={people}
            onMonth={changeMonth}
            onSelect={select}
            onPick={pick}
          />
        </div>
        <div className="border-t border-line pt-5 @4xl:col-span-4 @4xl:border-t-0 @4xl:pt-0">
          <CalendarDay
            ref={dayRef}
            day={selected}
            items={selectedItems}
            focused={focused}
            people={people}
            onAdd={() => addOn(selected)}
            onEdit={edit}
          />
        </div>
      </div>
      {dialogs}
    </section>
  );
}

/** Adding and changing dates: the event form, or a countdown's own. */
export function useCalendarDialogs(zone: string) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>({ key: 0, kind: "event", event: null, date: "" });
  const [open, setOpen] = useState(false);

  const addOn = (date: string) => {
    setDialog((current) => ({ key: current.key + 1, kind: "event", event: null, date }));
    setOpen(true);
  };
  const edit = (event: EventView) => {
    setDialog((current) =>
      event.countdown
        ? { key: current.key + 1, kind: "countdown", countdown: event.countdown }
        : { key: current.key + 1, kind: "event", event, date: "" },
    );
    setOpen(true);
  };

  const dialogs =
    dialog.kind === "event" ? (
      <EventDialog
        key={dialog.key}
        open={open}
        onOpenChange={setOpen}
        event={dialog.event}
        date={dialog.date}
        defaultZone={zone}
      />
    ) : (
      <CountdownDialog
        key={dialog.key}
        open={open}
        onOpenChange={setOpen}
        countdown={dialog.countdown}
        defaultZone={zone}
        onSaved={() => router.refresh()}
      />
    );

  return { addOn, edit, dialogs };
}
