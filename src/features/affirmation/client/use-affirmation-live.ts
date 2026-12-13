"use client";

/**
 * Keeps the affirmation the same on both screens: calls `onChange` when the
 * space's affirmation_days row changes (the other partner turned the card),
 * when the day changes where the space keeps its calendar, and when the tab
 * comes back after a while. Realtime only sends rows the member can read.
 */
import { useEffect, useEffectEvent } from "react";
import { joinChannel } from "@/lib/realtime/join-channel";

const DEBOUNCE_MS = 150;
const STALE_AFTER_MS = 15_000;
/** setTimeout's ceiling (about 24 days). */
const MAX_DELAY = 2_147_000_000;

export function useAffirmationLive(spaceId: string, nextChangeAt: string, onChange: () => void) {
  const changed = useEffectEvent(onChange);

  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => changed(), DEBOUNCE_MS);
    };

    const filter = `space_id=eq.${spaceId}`;
    const leave = joinChannel(
      (supabase) =>
        supabase
          .channel(`affirmation:${spaceId}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "affirmation_days", filter }, refresh)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "affirmation_days", filter }, refresh),
      refresh,
    );

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_MS) refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      leave();
    };
  }, [spaceId]);

  // A new day where the space keeps its calendar: a new affirmation.
  useEffect(() => {
    const delay = Date.parse(nextChangeAt) - Date.now() + 1000;
    if (!Number.isFinite(delay)) return;
    const timer = window.setTimeout(() => changed(), Math.min(Math.max(delay, 1000), MAX_DELAY));
    return () => window.clearTimeout(timer);
  }, [nextChangeAt]);
}
