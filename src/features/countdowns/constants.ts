/**
 * Countdowns: the values the database accepts (events.icon, events.accent,
 * events.event_type) and the limits its checks enforce. Labels live in
 * t.countdowns.
 */
import { EVENT_TYPES, type EventType } from "@/features/home/constants";

/** events.icon. Each key maps to one drawing in countdown-icon.tsx. */
export const COUNTDOWN_ICONS = [
  "heart",
  "plane",
  "gift",
  "cake",
  "star",
  "sparkles",
  "tree",
  "sun",
  "home",
  "gem",
  "party",
  "flower",
] as const;
export type CountdownIcon = (typeof COUNTDOWN_ICONS)[number];
export const isCountdownIcon = (value: unknown): value is CountdownIcon =>
  typeof value === "string" && (COUNTDOWN_ICONS as readonly string[]).includes(value);

/**
 * Suggested accents, from the design palette. Any #rrggbb is accepted
 * (events_accent); these are the ones offered first.
 */
export const COUNTDOWN_ACCENTS = [
  "#713d46", // burgundy
  "#c08a92", // rose
  "#b78d7b", // clay
  "#b39a70", // gold
  "#879080", // sage
  "#6f8296", // dusk
  "#8e819e", // lilac
  "#4a4540", // ink
] as const;
export const ACCENT_PATTERN = /^#[0-9a-f]{6}$/;

/** The category is the event's type. "custom" reads as "no particular occasion". */
export const COUNTDOWN_CATEGORIES = EVENT_TYPES;
export type CountdownCategory = EventType;

/** A sensible drawing for each occasion, until one is chosen. */
export const CATEGORY_ICON: Record<CountdownCategory, CountdownIcon> = {
  reunion: "heart",
  birthday: "cake",
  anniversary: "gem",
  christmas: "tree",
  holiday: "sun",
  milestone: "star",
  custom: "sparkles",
  date_night: "flower",
  travel: "plane",
  special: "party",
};

export const COUNTDOWN_TITLE_MAX = 120;
export const COUNTDOWN_DESCRIPTION_MAX = 280;

/** Past countdowns stay on Home this long, marked as past, then step aside. */
export const PAST_DAYS_SHOWN = 14;
/** How many Home reads at most. */
export const COUNTDOWN_LIMIT = 24;
