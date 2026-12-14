/**
 * The shared calendar's arithmetic, pure so the server, the page and the
 * tests agree: the month grid, which day each event falls on (where it
 * happens), yearly events on each of their days, events that last several
 * days, your anniversary, and the upcoming list.
 *
 * Days are "YYYY-MM-DD" strings, compared as text. An event is placed on
 * the days it covers in its own time zone, so both of you see it on the
 * same day; letters and presents, which have no zone, on the viewer's.
 */
import { SCHEDULED_COLOR, TYPE_COLOR } from "./constants";
import { instantToZoned, sameDayIn, zonedToInstant } from "./time";
import type { CalendarData, EventView, ScheduledItem } from "./types";

const DAY_MS = 86_400_000;
/** A longer event is still drawn, but only on its first two months of days. */
const MAX_SPAN_DAYS = 62;

/* ---------------------------------------------------------------- days */

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** 0 for Sunday … 6 for Saturday. */
export const weekday = (date: string) => new Date(toUtc(date)).getUTCDay();

/** "YYYY-MM" of a day. */
export const monthOf = (date: string) => date.slice(0, 7);

/** The month `offset` months from `month` ("YYYY-MM"). */
export function addMonths(month: string, offset: number): string {
  const [year, index] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, index - 1 + offset, 1));
  return shifted.toISOString().slice(0, 7);
}

/** Today's date in `zone`. */
export const todayIn = (now: number, zone: string) => instantToZoned(new Date(now).toISOString(), zone).date;

/**
 * The days a month's grid shows, Sunday to Saturday: whole weeks from the
 * Sunday on or before the 1st to the Saturday on or after the last day.
 */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const start = addDays(first, -weekday(first));
  const end = addDays(last, 6 - weekday(last));
  const days: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Each day from `first` to `last`, at most MAX_SPAN_DAYS of them. */
function daysBetween(first: string, last: string): string[] {
  const days: string[] = [];
  for (let day = first; day <= last && days.length < MAX_SPAN_DAYS; day = addDays(day, 1)) days.push(day);
  return days;
}

/* --------------------------------------------------------- occurrences */

export type CalendarItem =
  | { kind: "event"; event: EventView }
  | { kind: "anniversary"; years: number }
  | ScheduledItem;

/** One time something happens: a yearly event has one each year. */
export type Occurrence = {
  /** Unique on the calendar: the item and its first day. */
  key: string;
  item: CalendarItem;
  startAt: string;
  endAt: string | null;
  /** The zone its days and times are read in. */
  zone: string;
  allDay: boolean;
  firstDay: string;
  lastDay: string;
  color: string;
};

export const eventColor = (event: EventView) => event.accent ?? TYPE_COLOR[event.type];

/** An event in `year`, for a yearly one; its only time otherwise. */
function eventOccurrence(event: EventView, year: number | null): Occurrence | null {
  let { startAt, endAt } = event;
  if (year !== null) {
    const origin = instantToZoned(event.startAt, event.timeZone);
    if (year < Number(origin.date.slice(0, 4))) return null;
    startAt = zonedToInstant(sameDayIn(origin.date, year), origin.time, event.timeZone);
    endAt = event.endAt
      ? new Date(Date.parse(startAt) + Date.parse(event.endAt) - Date.parse(event.startAt)).toISOString()
      : null;
  }
  const firstDay = instantToZoned(startAt, event.timeZone).date;
  const lastDay = endAt ? instantToZoned(endAt, event.timeZone).date : firstDay;
  return {
    key: `event:${event.id}:${firstDay}`,
    item: { kind: "event", event },
    startAt,
    endAt,
    zone: event.timeZone,
    allDay: event.allDay,
    firstDay,
    lastDay: lastDay < firstDay ? firstDay : lastDay,
    color: eventColor(event),
  };
}

function anniversaryOn(since: string, year: number, zone: string): Occurrence | null {
  const years = year - Number(since.slice(0, 4));
  if (years <= 0) return null;
  const day = sameDayIn(since, year);
  return {
    key: `anniversary:${day}`,
    item: { kind: "anniversary", years },
    startAt: zonedToInstant(day, "00:00", zone),
    endAt: null,
    zone,
    allDay: true,
    firstDay: day,
    lastDay: day,
    color: TYPE_COLOR.anniversary,
  };
}

function scheduledOccurrence(item: ScheduledItem, viewerZone: string): Occurrence {
  const day = instantToZoned(item.at, viewerZone).date;
  return {
    key: `${item.kind}:${item.id}`,
    item,
    startAt: item.at,
    endAt: null,
    zone: viewerZone,
    allDay: false,
    firstDay: day,
    lastDay: day,
    color: SCHEDULED_COLOR,
  };
}

/** An anniversary entered by hand stands for the one worked out from "Together since". */
function withoutDerivedAnniversaries(occurrences: Occurrence[]): Occurrence[] {
  const entered = new Set(
    occurrences.flatMap((o) => (o.item.kind === "event" && o.item.event.type === "anniversary" ? [o.firstDay] : [])),
  );
  return occurrences.filter((o) => o.item.kind !== "anniversary" || !entered.has(o.firstDay));
}

/** All-day first, then by time, then by title. */
export function byTime(a: Occurrence, b: Occurrence): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return Date.parse(a.startAt) - Date.parse(b.startAt) || a.key.localeCompare(b.key);
}

/** Everything that covers a day from `from` to `to`, by first day and time. */
export function occurrencesBetween(data: CalendarData, from: string, to: string, viewerZone: string): Occurrence[] {
  const years: number[] = [];
  // A year early: a yearly event that lasts can begin in December and cover January.
  for (let year = Number(from.slice(0, 4)) - 1; year <= Number(to.slice(0, 4)); year += 1) years.push(year);
  const covers = (o: Occurrence | null): o is Occurrence => o !== null && o.lastDay >= from && o.firstDay <= to;
  const since = data.togetherSince;

  const occurrences = [
    ...data.events.flatMap((event) =>
      (event.repeatsYearly ? years : [null]).map((year) => eventOccurrence(event, year)).filter(covers),
    ),
    ...(since ? years.map((year) => anniversaryOn(since, year, data.dayZone)).filter(covers) : []),
    ...data.scheduled.map((item) => scheduledOccurrence(item, viewerZone)).filter(covers),
  ];
  return withoutDerivedAnniversaries(occurrences).sort((a, b) => a.firstDay.localeCompare(b.firstDay) || byTime(a, b));
}

/** What each day shows, for the days from `from` to `to`. */
export function byDay(occurrences: Occurrence[], from: string, to: string): Map<string, Occurrence[]> {
  const days = new Map<string, Occurrence[]>();
  for (const occurrence of occurrences) {
    for (const day of daysBetween(occurrence.firstDay, occurrence.lastDay)) {
      if (day < from || day > to) continue;
      days.set(day, [...(days.get(day) ?? []), occurrence]);
    }
  }
  for (const list of days.values()) list.sort(byTime);
  return days;
}

/* ------------------------------------------------------------ upcoming */

/**
 * Not over at `now`: a day-long one until its last day is over where it
 * happens; one with a time until it ends (or starts, without an end).
 */
export function isAhead(occurrence: Occurrence, now: number): boolean {
  if (occurrence.allDay) return occurrence.lastDay >= todayIn(now, occurrence.zone);
  return Date.parse(occurrence.endAt ?? occurrence.startAt) > now;
}

/** The first of `candidates` that isn't over at `now`, as a list of none or one. */
const firstAhead = (candidates: (Occurrence | null)[], now: number): Occurrence[] => {
  const found = candidates.find((o): o is Occurrence => o !== null && isAhead(o, now));
  return found ? [found] : [];
};

/**
 * Your next anniversary from "Together since": the same month and day, this
 * year's while its day isn't over where the space keeps its calendar, else
 * next year's. Before a first year together, nothing to celebrate yet.
 */
export function nextAnniversary(since: string, zone: string, now: number): { at: string; years: number } | null {
  const today = todayIn(now, zone);
  const year = Number(today.slice(0, 4));
  const day = [year, year + 1].map((candidate) => sameDayIn(since, candidate)).find((candidate) => candidate >= today);
  if (!day) return null;
  const years = Number(day.slice(0, 4)) - Number(since.slice(0, 4));
  return years > 0 ? { at: zonedToInstant(day, "00:00", zone), years } : null;
}

/**
 * What lies ahead, soonest first: the next time of each event that isn't
 * over (a yearly one at its next occurrence), your next anniversary, and
 * letters and presents still to come.
 */
function anniversaryAhead(since: string | null, zone: string, now: number): Occurrence[] {
  const next = since ? nextAnniversary(since, zone, now) : null;
  const occurrence = since && next ? anniversaryOn(since, Number(instantToZoned(next.at, zone).date.slice(0, 4)), zone) : null;
  return occurrence ? [occurrence] : [];
}

export function upcoming(data: CalendarData, now: number, viewerZone: string, max: number): Occurrence[] {
  const year = Number(todayIn(now, "UTC").slice(0, 4));
  const years = [year - 1, year, year + 1, year + 2];
  const occurrences = [
    ...data.events.flatMap((event) =>
      firstAhead(event.repeatsYearly ? years.map((y) => eventOccurrence(event, y)) : [eventOccurrence(event, null)], now),
    ),
    ...anniversaryAhead(data.togetherSince, data.dayZone, now),
    ...data.scheduled.map((item) => scheduledOccurrence(item, viewerZone)).filter((o) => isAhead(o, now)),
  ];
  return withoutDerivedAnniversaries(occurrences)
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || byTime(a, b))
    .slice(0, max);
}
