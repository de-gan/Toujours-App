import type { Locale } from "@/i18n/config";
import type { Mood } from "@/features/together/constants";
import type { LetterType } from "@/features/letters/constants";
import type { EventType } from "./constants";

/** A date on the shared calendar, as both of you see it. */
export type EventView = {
  id: string;
  type: EventType;
  title: string;
  /** The reunion's place (events.description). */
  place: string | null;
  startAt: string;
  endAt: string | null;
  /** Where it happens: dates and times are shown here, for both of you. */
  timeZone: string;
  /** Set without a time (stored at 00:00 where it happens). */
  allDay: boolean;
  /** Only its creator or the space owner may remove it (the database enforces this). */
  canDelete: boolean;
};

/** This week's affirmation, the same for both of you (weekly_affirmation()). */
export type AffirmationView = {
  id: string;
  text: string;
  /** The language of `text`: the viewer's, unless only the other exists. */
  locale: Locale;
};

/** A photo recently pinned to the board. `src` is a short-lived signed link. */
export type LatelyPhoto = { id: string; src: string | undefined; caption: string | null };

/** One line of "Lately", newest first. */
export type LatelyLine =
  | {
      kind: "letter";
      id: string;
      at: string;
      title: string | null;
      letterType: LetterType;
      category: string | null;
      authorName: string | null;
      unread: boolean;
    }
  | { kind: "mood"; id: string; at: string; mine: boolean; name: string | null; mood: Mood }
  | { kind: "bucket"; id: string; at: string; title: string }
  | { kind: "update"; id: string; at: string; title: string; body: string | null }
  /** The partner: open presents they haven't opened yet. */
  | { kind: "presentsWaiting"; at: string; count: number }
  /** The owner: how many of the open presents the partner has opened. */
  | { kind: "presentsOpened"; at: string; opened: number; total: number; name: string | null };

/** One item of "Coming up", soonest first. Only what the viewer is allowed to know. */
export type ComingItem =
  | { kind: "event"; at: string; event: EventView }
  /** A letter to the viewer, still sealed: its envelope only (list_sealed_letters). */
  | { kind: "sealedLetter"; at: string; id: string; authorName: string | null }
  /** The viewer's own letter, scheduled to arrive. */
  | { kind: "letterOut"; at: string; id: string; recipientName: string | null }
  /** A wrapped present that unlocks (list_wrapped_presents). */
  | { kind: "present"; at: string; id: string; label: string | null };

export type HomeError =
  "notSignedIn" | "invalidInput" | "titleRequired" | "endBeforeStart" | "badTimeZone" | "notFound" | "failed";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: HomeError };
