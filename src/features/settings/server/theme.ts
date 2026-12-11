import "server-only";

import { cookies } from "next/headers";
import { THEME_COOKIE, isTheme, type Theme } from "../constants";

/** The theme stored in user_preferences.display_preferences, or "system". */
export function readTheme(displayPreferences: unknown): Theme {
  const theme =
    displayPreferences && typeof displayPreferences === "object"
      ? (displayPreferences as Record<string, unknown>).theme
      : undefined;
  return isTheme(theme) ? theme : "system";
}

/**
 * Remembers the theme on this device for the root layout's script, which
 * applies it before the first paint. "system" removes it, so the OS decides.
 * Server actions only (cookies are read-only while rendering).
 */
export async function rememberTheme(theme: Theme | null) {
  const store = await cookies();
  if (!theme || theme === "system") store.delete(THEME_COOKIE);
  else store.set(THEME_COOKIE, theme, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 400 });
}
