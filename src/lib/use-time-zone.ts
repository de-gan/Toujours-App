"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * The viewer's time zone. The server renders with `fallback` (the zone saved
 * in user_preferences, or UTC); right after hydration React re-renders with
 * the browser's zone, without a hydration mismatch.
 */
export function useTimeZone(fallback: string | null): string {
  return useSyncExternalStore(subscribe, browserZone, () => fallback ?? "UTC");
}
