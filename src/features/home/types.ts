import type { CountdownView } from "@/features/countdowns/types";
import type { EventType } from "./constants";

/**
 * An event on the shared calendar, as both of you see it: a row of `events`
 * that both of you can read. Countdowns are events too; they keep their own
 * form (`countdown`).
 */
export type EventView = {
  id: string;
  type: EventType;
  title: string;
  description: string | null;
  location: string | null;
  /** As stored: a yearly event's first time. Occurrences are worked out from it. */
  startAt: string;
  endAt: string | null;
  /** Where it happens: dates and times are shown here, for both of you. */
  timeZone: string;
  /** Set without a time (stored at 00:00 where it happens). */
  allDay: boolean;
  /** Comes back every year on the same day. */
  repeatsYearly: boolean;
  /** #rrggbb chosen for it, or null for its category's colour. */
  accent: string | null;
  createdBy: string;
  /** Set when it is a countdown: changed through the countdown form. */
  countdown: CountdownView | null;
};

/**
 * What the calendar shows, besides events: your anniversary (from "Together
 * since"), sealed letters to the viewer and their own letters on their way,
 * and presents that unlock. Only what the viewer is allowed to know.
 */
export type ScheduledItem =
  /** A letter to the viewer, still sealed: its envelope only (list_sealed_letters). */
  | { kind: "sealedLetter"; at: string; id: string; authorName: string | null }
  /** The viewer's own letter, scheduled to arrive. */
  | { kind: "letterOut"; at: string; id: string; recipientName: string | null }
  /** A wrapped present that unlocks (list_wrapped_presents). */
  | { kind: "present"; at: string; id: string; label: string | null };

export type CalendarData = {
  events: EventView[];
  scheduled: ScheduledItem[];
  /** couple_spaces.together_since, for the anniversary each year. */
  togetherSince: string | null;
  /** The zone the anniversary is kept in (couple_spaces.day_timezone). */
  dayZone: string;
  /** When it was read (ms): the first frame, so the markup hydrates. */
  checkedAt: number;
};

export type HomeError =
  | "notSignedIn"
  | "invalidInput"
  | "titleRequired"
  | "endBeforeStart"
  | "startTimeRequired"
  | "badTimeZone"
  | "notFound"
  | "failed";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: HomeError };
