"use client";

/**
 * Hooks every world page shares: whether the tab is hidden (animations
 * pause), and re-reading the world when the day or the time of day turns
 * (the database decides both, for both partners).
 */
import { useEffect, useSyncExternalStore } from "react";
import { loadWorld } from "../../actions";
import { useWorld, type WorldStore } from "../../client/store";
import type { WorldState } from "../../model";

/** Refusals that mean the screen was behind the world: re-read it. */
export const STALE = new Set(["conflict", "not_found", "slot_taken", "already_watered", "already_claimed", "already_done", "locked"]);

const subscribeVisibility = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};

export function usePageHidden() {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "hidden",
    () => false,
  );
}

const selectTime = (s: WorldState) => s.time;

/** Re-reads the world when the time of day changes or a new day starts. */
export function useClock(store: WorldStore, enabled = true) {
  const time = useWorld(store, selectTime);
  useEffect(() => {
    const at = Math.min(
      new Date(time.next_phase_at).getTime(),
      new Date(time.next_day_at).getTime(),
      time.weather ? new Date(time.weather.next_at).getTime() : Infinity,
    );
    // A little after the boundary, so the database is past it too.
    const wait = Math.max(1_000, at - Date.now() + 1_500);
    if (!enabled || !Number.isFinite(wait) || wait > 2 ** 31 - 1) return;
    const timer = window.setTimeout(async () => {
      const result = await loadWorld();
      if (result.ok) store.replace(result.data);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [store, enabled, time.next_phase_at, time.next_day_at, time.weather]);
}
