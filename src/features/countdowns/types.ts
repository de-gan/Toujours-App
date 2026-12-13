import type { CountdownCategory, CountdownIcon } from "./constants";

/** A countdown both of you see (an event with show_countdown). */
export type CountdownView = {
  id: string;
  category: CountdownCategory;
  title: string;
  description: string | null;
  startAt: string;
  /** The last day, for occasions that last (a reunion, a trip). */
  endAt: string | null;
  /** Where it happens: its day and time are read there, for both of you. */
  timeZone: string;
  /** Set without a time (stored at 00:00 where it happens). */
  allDay: boolean;
  icon: CountdownIcon | null;
  /** #rrggbb, or null for the default. */
  accent: string | null;
  createdBy: string;
  /** Comes back every year: startAt/endAt are its next occurrence. */
  repeatsYearly: boolean;
  /** Pinned to lead Home (one per space). */
  main: boolean;
};

export type CountdownError =
  | "notSignedIn"
  | "invalidInput"
  | "titleRequired"
  | "endBeforeStart"
  | "badTimeZone"
  | "notFound"
  | "failed";

export type CountdownResult<T> = { ok: true; data: T } | { ok: false; error: CountdownError };
