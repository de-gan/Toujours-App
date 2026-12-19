/**
 * Home: the values the database defines (events.event_type) and the limits
 * its checks enforce (M-27, events_location_length). Labels live in t.home.
 */

/** Every events.event_type. Also a countdown's category. "custom" reads as General. */
export const EVENT_TYPES = [
  "reunion",
  "birthday",
  "anniversary",
  "christmas",
  "holiday",
  "milestone",
  "custom",
  "date_night",
  "travel",
  "special",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const isEventType = (value: string): value is EventType => (EVENT_TYPES as readonly string[]).includes(value);

/**
 * The categories offered when adding an event to the calendar. An event of
 * another kind (christmas, holiday, milestone: set as a countdown or before
 * the calendar) keeps its kind, which its form then also offers.
 */
export const CALENDAR_CATEGORIES = [
  "custom",
  "reunion",
  "anniversary",
  "birthday",
  "date_night",
  "travel",
  "special",
] as const satisfies readonly EventType[];

/**
 * The colour of each kind on the calendar, from the design palette (the
 * countdowns' accents), when an event has none of its own (events.accent).
 */
export const TYPE_COLOR: Record<EventType, string> = {
  reunion: "#6d2333", // burgundy
  anniversary: "#c08a92", // rose
  birthday: "#c2a36b", // brass
  date_night: "#8a6878", // plum
  travel: "#7d655d", // mocha
  special: "#b78d7b", // clay
  custom: "#879080", // sage
  christmas: "#879080",
  holiday: "#c2a36b",
  milestone: "#b78d7b",
};

/** Letters and presents on the calendar: a quiet taupe (they are not events), visible on light and dark. */
export const SCHEDULED_COLOR = "#968a7e";

export const EVENT_TITLE_MAX = 200;
export const EVENT_DESCRIPTION_MAX = 2000;
export const EVENT_LOCATION_MAX = 200;

/** Occasions that come back every year: new events of these kinds repeat unless unticked. */
export const YEARLY_TYPES: readonly EventType[] = ["birthday", "anniversary", "christmas"];

/** The upcoming list under the calendar shows this many at first, and at most this many in all. */
export const UPCOMING_SHOWN = 5;
export const UPCOMING_MAX = 20;

/** How many of the space's events Home reads for the calendar (newest kept if there are more). */
export const CALENDAR_LIMIT = 1000;

/** Labels shown in a day cell on wider screens before "+N". */
export const CELL_LABELS = 2;
