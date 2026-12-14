/**
 * Countdown arithmetic. Pure, so the server, the cards and the tests agree.
 *
 * A countdown happens somewhere: its day is the calendar day where it takes
 * place (its time zone), so "in 3 days" and "today" read the same for both
 * of you, wherever each of you is.
 */
import { countdown as remaining, instantToZoned } from "@/features/home/time";

const DAY_MS = 86_400_000;

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

/** Calendar days from today to the countdown's day, both where it happens (negative once past). */
export function daysUntil(startAt: string, zone: string, now: number): number {
  const target = instantToZoned(startAt, zone).date;
  const today = instantToZoned(new Date(now).toISOString(), zone).date;
  return Math.round(dayNumber(target) - dayNumber(today));
}

/**
 * Whole days left until it starts: the big number on the featured
 * countdown's clock. "N days to go" uses this everywhere, so the clock and
 * every line about the same moment agree (only "today" and "tomorrow"
 * name calendar days).
 */
export function daysToGo(startAt: string, now: number): number {
  return remaining(Date.parse(startAt), now).days;
}

export type CountdownPhase = "upcoming" | "today" | "ongoing" | "past";

type Timing = { startAt: string; endAt: string | null; timeZone: string };

/**
 * - upcoming: its day hasn't come yet;
 * - today: its day is today where it happens (even once its time has passed);
 * - ongoing: it has started and its last day isn't over (only with an end);
 * - past: its day (or its last day) is behind us.
 */
export function countdownPhase(countdown: Timing, now: number): CountdownPhase {
  const start = Date.parse(countdown.startAt);
  if (countdown.endAt && now >= start && now < Date.parse(countdown.endAt)) return "ongoing";
  const days = daysUntil(countdown.startAt, countdown.timeZone, now);
  if (days > 0) return "upcoming";
  if (days === 0) return "today";
  return "past";
}

/**
 * The countdown Home features: the pinned one while it isn't past, else the
 * next reunion, else the soonest that isn't past.
 */
export function featuredCountdown<T extends Timing & { main: boolean; category: string }>(
  countdowns: readonly T[],
  now: number,
): T | null {
  const current = countdowns.filter((countdown) => countdownPhase(countdown, now) !== "past");
  return (
    current.find((countdown) => countdown.main) ??
    current.find((countdown) => countdown.category === "reunion") ??
    current[0] ??
    null
  );
}

/** Coming and current first, soonest first; then the past, most recent first. */
export function byCountdownOrder(now: number) {
  return (a: Timing, b: Timing) => {
    const pastA = countdownPhase(a, now) === "past";
    const pastB = countdownPhase(b, now) === "past";
    if (pastA !== pastB) return pastA ? 1 : -1;
    return pastA ? Date.parse(b.startAt) - Date.parse(a.startAt) : Date.parse(a.startAt) - Date.parse(b.startAt);
  };
}
