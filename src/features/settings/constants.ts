/** Settings: the choices people make, and their limits (mirrored by M-28 checks). */

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Remembers the theme on this device, so the page is painted right before any script runs. */
export const THEME_COOKIE = "toujours-theme";

export const DISTANCE_UNITS = ["km", "mi"] as const;
export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

/**
 * What each person may be told about (docs/mobile/native-plan.md §13). Stored
 * in user_preferences.notification_preferences ({ key: boolean }) and read by
 * push_wants() in the database. A missing key means yes for news of the
 * partner, and no for a reminder. Older keys ("surprises", "reunion") may still
 * be stored; nothing sends them.
 */
export const NEWS_KEYS = ["letters", "notes", "moods", "connection", "countdowns", "memories"] as const;
export const REMINDER_KEYS = ["reminder_mood", "reminder_connection", "reminder_tree"] as const;
export const NOTIFICATION_KEYS = [...NEWS_KEYS, ...REMINDER_KEYS] as const;
export type NotificationKey = (typeof NOTIFICATION_KEYS)[number];

export const DISPLAY_NAME_MAX = 60;
export const SPACE_NAME_MAX = 60;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);
export const isDistanceUnit = (value: unknown): value is DistanceUnit => DISTANCE_UNITS.includes(value as DistanceUnit);
