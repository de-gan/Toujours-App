/** Settings: the choices people make, and their limits (mirrored by M-28 checks). */

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Remembers the theme on this device, so the page is painted right before any script runs. */
export const THEME_COOKIE = "toujours-theme";

export const DISTANCE_UNITS = ["km", "mi"] as const;
export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

/**
 * What each person may be told about. Stored in
 * user_preferences.notification_preferences ({ key: boolean }); a missing key
 * means "yes". Toujours doesn't send notifications yet: these are kept for
 * when it does.
 */
export const NOTIFICATION_KEYS = ["letters", "surprises", "reunion", "moods", "memories"] as const;
export type NotificationKey = (typeof NOTIFICATION_KEYS)[number];

export const DISPLAY_NAME_MAX = 60;
export const SPACE_NAME_MAX = 60;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);
export const isDistanceUnit = (value: unknown): value is DistanceUnit => DISTANCE_UNITS.includes(value as DistanceUnit);
