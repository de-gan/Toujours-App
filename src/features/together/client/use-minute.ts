"use client";

import { useSyncExternalStore } from "react";

/** Current time, rounded to the minute and updated every minute; null during server render. */
function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 15_000);
  return () => window.clearInterval(timer);
}
const minute = () => Math.floor(Date.now() / 60_000) * 60_000;

export function useMinute(): number | null {
  return useSyncExternalStore(subscribe, minute, () => null);
}
