"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { joinChannel } from "@/lib/realtime/join-channel";
import type { ColoringStore, Snapshot } from "./store";

export function useColoring<T>(store: ColoringStore, select: (snapshot: Snapshot) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.snapshot),
    () => select(store.snapshot),
  );
}

/**
 * Keeps a colouring saved and, when it is shared, live: re-reads it when the
 * partner changes it and says whether they are colouring it now. The channel
 * carries only which work changed; the picture is read again under RLS.
 */
export function useColoringLive(store: ColoringStore, spaceId: string | null, userId: string): boolean {
  const shared = useColoring(store, (s) => s.shared);
  const [together, setTogether] = useState(false);

  // Next keeps a page you leave and shows it again when you return: what it
  // holds may be old by then (another device, or the partner), so read again.
  const opened = useRef(false);
  useEffect(() => {
    store.resume();
    if (opened.current) void store.refresh();
    opened.current = true;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void store.flush();
      else void store.refresh();
    };
    const save = () => void store.flush();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    window.addEventListener("online", save);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
      window.removeEventListener("online", save);
      store.dispose();
    };
  }, [store]);

  useEffect(() => {
    if (!shared || !spaceId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void store.refresh(), 250);
    };
    const leave = joinChannel((supabase) => {
      const channel = supabase.channel(`coloring:${spaceId}`, { config: { private: true, presence: { key: userId } } });
      return channel
        .on("broadcast", { event: "changed" }, ({ payload }: { payload?: { work?: string } }) => {
          if (payload?.work === store.id) soon();
        })
        .on("presence", { event: "sync" }, () => {
          const here = Object.entries(channel.presenceState<{ work?: string }>());
          setTogether(here.some(([key, places]) => key !== userId && places.some((place) => place.work === store.id)));
          // Our own arrival is announced once the channel knows who is here.
          if (!here.some(([key]) => key === userId)) void channel.track({ work: store.id });
        });
    }, soon);
    return () => {
      clearTimeout(timer);
      setTogether(false);
      leave();
    };
  }, [store, spaceId, userId, shared]);

  return together;
}
