"use client";

/**
 * Keeps an open world page current.
 *
 * The database announces every change on the space's private topic
 * `world:{space}` (only members can join it), with just its kind and the
 * world's new version, never contents. When the version is ahead of what
 * this screen shows, the world is re-read (once, after a short pause, so an
 * action that records several changes is one re-read). Nothing is re-read
 * while the tab is hidden; on its return, the world is re-read if anything
 * was announced meanwhile or the channel dropped.
 */
import { useEffect, useEffectEvent } from "react";
import { z } from "zod";
import { joinChannel } from "@/lib/realtime/join-channel";
import { loadWorld } from "../actions";
import type { WorldStore } from "./store";

const DEBOUNCE_MS = 250;

const announcement = z.object({ kind: z.string(), version: z.number().int() });

/** `enabled` false: nothing is joined (a preview of a sample world). */
export function useWorldLive(spaceId: string, store: WorldStore, enabled = true) {
  const reread = useEffectEvent(async () => {
    const result = await loadWorld();
    if (result.ok) store.replace(result.data);
  });

  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    let missed = false;

    const soon = () => {
      if (document.visibilityState !== "visible") {
        missed = true;
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void reread(), DEBOUNCE_MS);
    };

    const leave = joinChannel(
      (supabase) =>
        supabase.channel(`world:${spaceId}`, { config: { private: true } }).on("broadcast", { event: "changed" }, (message) => {
          const parsed = announcement.safeParse(message.payload);
          // Our own action's answer already brought this version.
          if (parsed.success && parsed.data.version <= store.version) return;
          soon();
        }),
      soon,
    );

    const onVisible = () => {
      if (document.visibilityState === "visible" && missed) {
        missed = false;
        soon();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      leave();
    };
  }, [spaceId, store, enabled]);
}
