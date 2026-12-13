"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * The current time, rounded to `step` ms and updated as it moves on. The
 * server renders with `serverNow` (when the data was read), so the markup
 * hydrates without a mismatch and then follows the clock.
 */
export function useNow(step: number, serverNow: number): number {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const timer = window.setInterval(onChange, Math.min(step, 15_000));
      return () => window.clearInterval(timer);
    },
    [step],
  );
  const read = useCallback(() => Math.floor(Date.now() / step) * step, [step]);
  return useSyncExternalStore(subscribe, read, () => serverNow);
}
