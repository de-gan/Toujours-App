import type { CountdownView } from "@/features/countdowns/types";
import type { EventType } from "./constants";

/** A date on the shared calendar, as both of you see it. */
export type EventView = {
  id: string;
  type: EventType;
  title: string;
  startAt: string;
  endAt: string | null;
  /** Where it happens: dates and times are shown here, for both of you. */
  timeZone: string;
  /** Set without a time (stored at 00:00 where it happens). */
  allDay: boolean;
  /** Comes back every year: startAt/endAt are its next occurrence. */
  repeatsYearly: boolean;
};

/** One item of "Coming up", soonest first. Only what the viewer is allowed to know. */
export type ComingItem =
  /** A countdown still to come (it also has its own card on Home). */
  | { kind: "countdown"; at: string; countdown: CountdownView }
  | { kind: "event"; at: string; event: EventView }
  /** Your next anniversary, worked out from "Together since" (Settings). */
  | { kind: "anniversary"; at: string; years: number; zone: string }
  /** A letter to the viewer, still sealed: its envelope only (list_sealed_letters). */
  | { kind: "sealedLetter"; at: string; id: string; authorName: string | null }
  /** The viewer's own letter, scheduled to arrive. */
  | { kind: "letterOut"; at: string; id: string; recipientName: string | null }
  /** A wrapped present that unlocks (list_wrapped_presents). */
  | { kind: "present"; at: string; id: string; label: string | null };

export type HomeError =
  "notSignedIn" | "invalidInput" | "titleRequired" | "badTimeZone" | "notFound" | "failed";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: HomeError };
