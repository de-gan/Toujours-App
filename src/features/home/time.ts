/**
 * Time-zone arithmetic for dates people set "where it happens". Pure: used by
 * the server actions (which decide) and the forms (which display).
 *
 * An event is stored as an instant (events.start_at) plus the time zone it
 * happens in (events.timezone). Both of you see its date and time in that
 * zone, so a reunion at 18:30 in Paris reads the same on both screens; the
 * countdown runs to the instant, which is the same everywhere.
 */

/** Is `zone` an IANA time zone this browser or server knows? */
export function isTimeZone(zone: string): boolean {
  if (zone === "UTC") return true;
  try {
    return Intl.supportedValuesOf("timeZone").includes(zone);
  } catch {
    return false;
  }
}

/** Every time zone, for a picker (UTC first). */
export function timeZones(): string[] {
  try {
    return ["UTC", ...Intl.supportedValuesOf("timeZone").filter((zone) => zone !== "UTC")];
  } catch {
    return ["UTC"];
  }
}

/** "Europe/Paris" → "Paris", "America/Port_of_Spain" → "Port of Spain". */
export const zoneCity = (zone: string) => (zone.split("/").at(-1) ?? zone).replace(/_/g, " ");

/** The wall clock of `instant` (ms) in `zone`, as UTC fields. */
function wallClock(instant: number, zone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(instant))
      .map((part) => [part.type, Number(part.value)]),
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

/**
 * The instant of a wall-clock date and time in `zone`, e.g. 2027-02-14 18:30
 * in Europe/Paris → 2027-02-14T17:30:00.000Z. A time skipped by a
 * daylight-saving change moves forward by the gap.
 */
export function zonedToInstant(date: string, time: string, zone: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const first = wall - (wallClock(wall, zone) - wall);
  const second = wall - (wallClock(first, zone) - first);
  // In a skipped hour no instant shows this wall clock; `first` lies after the gap.
  return new Date(wallClock(second, zone) === wall ? second : first).toISOString();
}

/** The wall-clock date ("YYYY-MM-DD") and time ("HH:mm") of `iso` in `zone`, to prefill a form. */
export function instantToZoned(iso: string, zone: string): { date: string; time: string } {
  const wall = new Date(wallClock(Date.parse(iso), zone)).toISOString();
  return { date: wall.slice(0, 10), time: wall.slice(11, 16) };
}

/**
 * Dates set without a time are stored at 00:00 where they happen, and shown
 * without one. (The table has no all-day flag; midnight exactly stands in.)
 */
export const isAllDay = (iso: string, zone: string) => instantToZoned(iso, zone).time === "00:00";

export type Countdown = { days: number; hours: number; minutes: number; seconds: number };

/** Whole days, hours, minutes and seconds from `now` to `target` (ms), never negative. */
export function countdown(target: number, now: number): Countdown {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** The same month and day in `year`; 29 February falls on the 28th in other years. */
export function sameDayIn(date: string, year: number): string {
  const [, month, day] = date.split("-");
  const shown = month === "02" && day === "29" && !isLeap(year) ? "28" : day;
  return `${String(year).padStart(4, "0")}-${month}-${shown}`;
}

/**
 * When a yearly date next happens, as of `now` (ms): the same month, day and
 * time where it happens, this year while its day (or its last day) isn't
 * over there, otherwise next year. A date still ahead of its first time is
 * left as it is. How long it lasts (end − start) is kept.
 */
export function nextOccurrence(
  date: { startAt: string; endAt: string | null; timeZone: string },
  now: number,
): { startAt: string; endAt: string | null } {
  if (Date.parse(date.startAt) > now) return { startAt: date.startAt, endAt: date.endAt };
  const zone = date.timeZone;
  const start = instantToZoned(date.startAt, zone);
  const length = date.endAt ? Date.parse(date.endAt) - Date.parse(date.startAt) : null;
  const today = instantToZoned(new Date(now).toISOString(), zone).date;
  const thisYear = Number(today.slice(0, 4));
  for (const year of [thisYear, thisYear + 1]) {
    const startAt = zonedToInstant(sameDayIn(start.date, year), start.time, zone);
    const endAt = length === null ? null : new Date(Date.parse(startAt) + length).toISOString();
    const lastDay = instantToZoned(endAt ?? startAt, zone).date;
    if (lastDay >= today) return { startAt, endAt };
  }
  // Unreachable: next year's day is always ahead.
  return { startAt: date.startAt, endAt: date.endAt };
}
