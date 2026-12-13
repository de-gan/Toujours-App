/**
 * Home: the values the database defines (events.event_type) and the limits
 * its checks enforce (M-27). Labels live in t.home.
 */

/** Every events.event_type. Also a countdown's category; "reunion" is only offered for countdowns. */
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

/** The kinds offered when adding a date to "Coming up". */
export const OTHER_EVENT_TYPES = ["birthday", "anniversary", "christmas", "holiday", "milestone", "custom"] as const satisfies readonly EventType[];

export const EVENT_TITLE_MAX = 200;
export const EVENT_DESCRIPTION_MAX = 2000;

/** How many of each thing Home shows: enough to feel alive, never a feed. */
export const LATELY_MEMORIES = 4;
export const LATELY_LINES = 5;
export const COMING_UP = 5;
/** "Lately" looks this far back. */
export const LATELY_DAYS = 30;
