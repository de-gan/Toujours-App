"use client";

/**
 * The tree on this screen: the last state the database returned. It is
 * re-read when your partner changes something (a signal on the private topic
 * `tree:{space}`: a kind and a version, never contents), when the day or the
 * light turns, and when the tab or the page comes back after missing either.
 * Nothing polls.
 */
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { z } from "zod";
import { joinChannel } from "@/lib/realtime/join-channel";
import { isNewer, type TreeState } from "../model";
import type { TreeResult } from "../types";

const signal = z.object({ version: z.number().int() });

export function useTree(initial: TreeState, read: () => Promise<TreeResult>, spaceId: string | null) {
  const [state, setState] = useState(initial);
  const take = useCallback((next: TreeState) => setState((current) => (isNewer(current, next) ? next : current)), []);

  const reread = useEffectEvent(async () => {
    // Out of reach for a moment: what is shown stays, and the next signal or return reads again.
    const result = await read().catch(() => null);
    if (result?.ok) take(result.data);
  });
  const isKnown = useEffectEvent((version: number) => (state.tree?.version ?? 0) >= version);
  const isPast = useEffectEvent(() => Date.now() > Math.min(Date.parse(state.clock.next_day_at), Date.parse(state.clock.next_phase_at)));

  // Next keeps a page you leave and shows it again when you return. It heard
  // nothing meanwhile, so read again.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) void reread();
    opened.current = true;
  }, []);

  // Your partner's changes.
  useEffect(() => {
    if (!spaceId) return;
    let timer: number | undefined;
    let missed = false;
    const soon = () => {
      if (document.visibilityState !== "visible") {
        missed = true;
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void reread(), 250);
    };
    const leave = joinChannel(
      (supabase) =>
        supabase.channel(`tree:${spaceId}`, { config: { private: true } }).on("broadcast", { event: "changed" }, (message) => {
          const parsed = signal.safeParse(message.payload);
          // Our own action's answer already brought this version.
          if (parsed.success && isKnown(parsed.data.version)) return;
          soon();
        }),
      soon,
    );
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !(missed || isPast())) return;
      missed = false;
      soon();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      leave();
    };
  }, [spaceId]);

  // The day and the light turn by themselves: one timer, for whichever is next.
  const { next_day_at: nextDay, next_phase_at: nextPhase } = state.clock;
  useEffect(() => {
    if (!spaceId) return;
    // A little after the boundary, so the database is past it too.
    const wait = Math.max(5_000, Math.min(Date.parse(nextDay), Date.parse(nextPhase)) - Date.now() + 1_500);
    const timer = window.setTimeout(() => document.visibilityState === "visible" && void reread(), wait);
    return () => window.clearTimeout(timer);
  }, [spaceId, nextDay, nextPhase]);

  return { state, take };
}
