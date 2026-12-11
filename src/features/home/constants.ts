/**
 * Home: the values the database defines (events.event_type) and the limits
 * its checks enforce (M-27). Labels live in t.home.
 */

/** Every events.event_type. "reunion" is set from the countdown, the rest from "Coming up". */
export const EVENT_TYPES = [
  "reunion",
  "birthday",
  "anniversary",
  "christmas",
  "holiday",
  "milestone",
  "custom",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const isEventType = (value: string): value is EventType => (EVENT_TYPES as readonly string[]).includes(value);

/** The kinds offered when adding a date other than the reunion. */
export const OTHER_EVENT_TYPES = EVENT_TYPES.filter((type) => type !== "reunion");

export const EVENT_TITLE_MAX = 200;
export const EVENT_DESCRIPTION_MAX = 2000;
/** The reunion's optional place, kept in events.description. */
export const PLACE_MAX = 120;

/** How many of each thing Home shows: enough to feel alive, never a feed. */
export const LATELY_MEMORIES = 4;
export const LATELY_LINES = 5;
export const COMING_UP = 5;
/** "Lately" looks this far back. */
export const LATELY_DAYS = 30;
