"use client";

/**
 * How the Upcoming widget reaches the calendar widget when both are on
 * Home: choosing an upcoming date opens its day on the calendar. The
 * calendar registers while it is shown; without one, Upcoming opens the
 * date itself (see UpcomingWidget).
 */
import { useSyncExternalStore } from "react";
import type { Occurrence } from "./calendar";

type Listener = (occurrence: Occurrence) => void;

const calendars = new Set<Listener>();
const watchers = new Set<() => void>();
const notify = () => watchers.forEach((watch) => watch());

/** The calendar, while shown: receives the dates chosen elsewhere. Returns a cleanup. */
export function listenForCalendarFocus(listener: Listener): () => void {
  calendars.add(listener);
  notify();
  return () => {
    calendars.delete(listener);
    notify();
  };
}

/** Opens this date's day on the calendar; false when no calendar is shown. */
export function focusOnCalendar(occurrence: Occurrence): boolean {
  if (!calendars.size) return false;
  calendars.forEach((listener) => listener(occurrence));
  return true;
}

/** Whether a calendar is on the page now. */
export function useCalendarShown(): boolean {
  return useSyncExternalStore(
    (watch) => {
      watchers.add(watch);
      return () => watchers.delete(watch);
    },
    () => calendars.size > 0,
    () => false,
  );
}
