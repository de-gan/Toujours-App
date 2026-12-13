/**
 * "Coming up" arithmetic, pure so the server and the tests agree: your next
 * anniversary, and one entry per occasion when the same one was entered
 * twice (a countdown and a date, or a date and "Together since").
 */
import { instantToZoned, sameDayIn, zonedToInstant } from "./time";
import type { ComingItem } from "./types";

/**
 * Your next anniversary, from "Together since": the same month and day, this
 * year if it hasn't passed where the space keeps its calendar, else next.
 */
export function nextAnniversary(since: string, zone: string, now: number): { at: string; years: number } | null {
  const today = instantToZoned(new Date(now).toISOString(), zone).date;
  const year = Number(today.slice(0, 4));
  const day = [year, year + 1].map((candidate) => sameDayIn(since, candidate)).find((candidate) => candidate >= today);
  if (!day) return null;
  const years = Number(day.slice(0, 4)) - Number(since.slice(0, 4));
  return years > 0 ? { at: zonedToInstant(day, "00:00", zone), years } : null;
}

/** The calendar day an item falls on where it happens, to spot one occasion entered twice. */
const occasionKey = (type: string, at: string, zone: string) => `${type}|${instantToZoned(at, zone).date}`;

/**
 * Keeps one entry per occasion and day: a countdown wins over a date of the
 * same kind on the same day, and an anniversary entered by hand wins over
 * the one worked out from "Together since".
 */
export function withoutDuplicates(items: ComingItem[]): ComingItem[] {
  const rank = (item: ComingItem) => (item.kind === "countdown" ? 0 : item.kind === "event" ? 1 : 2);
  const keyOf = (item: ComingItem) => {
    switch (item.kind) {
      case "countdown":
        return occasionKey(item.countdown.category, item.countdown.startAt, item.countdown.timeZone);
      case "event":
        return occasionKey(item.event.type, item.event.startAt, item.event.timeZone);
      case "anniversary":
        return occasionKey("anniversary", item.at, item.zone);
      default:
        return null;
    }
  };
  const kept = new Map<string, ComingItem>();
  const rest: ComingItem[] = [];
  for (const item of [...items].sort((a, b) => rank(a) - rank(b))) {
    const key = keyOf(item);
    if (key === null) rest.push(item);
    else if (!kept.has(key)) kept.set(key, item);
  }
  return [...kept.values(), ...rest].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

