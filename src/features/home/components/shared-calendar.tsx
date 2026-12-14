"use client";

/**
 * The shared calendar on Home: the month beside the chosen day, and what's
 * coming up. Both of you add, change and delete events (the database
 * enforces who may); countdowns are events too and open their own form.
 * Your anniversary, sealed letters, your letters on their way and presents
 * that unlock have their day here as well, as far as you may know of them.
 *
 * The whole calendar is read once (loadCalendar), so months change at once;
 * it is re-read when either of you changes an event (Realtime on events).
 */
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { CountdownDialog } from "@/features/countdowns/components/countdown-dialog";
import type { CountdownView } from "@/features/countdowns/types";
import type { People } from "@/features/together/components/people";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { byDay, monthGrid, monthOf, occurrencesBetween, todayIn, upcoming, type Occurrence } from "../calendar";
import { UPCOMING_MAX } from "../constants";
import type { CalendarData, EventView } from "../types";
import { cardSurface } from "./dashboard-card";
import { CalendarDay } from "./calendar-day";
import { CalendarMonth } from "./calendar-month";
import { CalendarUpcoming } from "./calendar-upcoming";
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
  const router = useRouter();
  const zone = useTimeZone(timeZone);
  const now = useNow(60_000, data.checkedAt);
  const today = todayIn(now, zone);

  // Until you choose, the calendar follows today (which the browser's zone may move after hydration).
  const [chosenMonth, setMonth] = useState<string | null>(null);
  const [chosen, setSelected] = useState<string | null>(null);
  const month = chosenMonth ?? monthOf(today);
  const selected = chosen ?? today;
  const [focused, setFocused] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ key: 0, kind: "event", event: null, date: "" });
  const [open, setOpen] = useState(false);
  const dayRef = useRef<HTMLElement>(null);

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
  const next = useMemo(() => upcoming(data, now, zone, UPCOMING_MAX), [data, now, zone]);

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
  const openUpcoming = (o: Occurrence) => {
    setMonth(monthOf(o.firstDay));
    setSelected(o.firstDay);
    setFocused(o.key);
    // On a phone the day sits below the month: bring it into view.
    requestAnimationFrame(() => dayRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
      <div className={cn(cardSurface, "gap-0 p-3 sm:p-6 lg:col-span-8")}>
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
      <div className="flex flex-col gap-8 lg:col-span-4">
        <CalendarDay
          ref={dayRef}
          day={selected}
          items={selectedItems}
          focused={focused}
          people={people}
          onAdd={() => addOn(selected)}
          onEdit={edit}
        />
        <CalendarUpcoming items={next} now={now} people={people} onOpen={openUpcoming} />
      </div>

      {dialog.kind === "event" ? (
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
      )}
    </div>
  );
}
