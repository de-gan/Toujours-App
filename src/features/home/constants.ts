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

/** Occasions that come back every year: new dates of these kinds repeat unless unticked. */
export const YEARLY_TYPES: readonly EventType[] = ["birthday", "anniversary", "christmas"];

/** "Coming up" shows this many at first, and at most this many in all. */
export const COMING_UP_SHOWN = 5;
export const COMING_UP = 20;
