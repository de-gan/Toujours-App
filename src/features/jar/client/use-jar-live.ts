"use client";

/**
 * Keeps the jars current while the page is open.
 *
 * Unopened notes are invisible to their recipient, so row changes can't be
 * streamed to them. Instead, every change to a note in this space makes the
 * database send a content-free "changed" broadcast on the private channel
 * `jar:{space_id}` (only members may join); the page then asks for a fresh
 * snapshot. Also catches up after the tab was in the background, or the
 * connection dropped.
 */
import { useEffect, useEffectEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function useJarLive(spaceId: string, onChange: () => void) {
  const changed = useEffectEvent(onChange);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let disposed = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let dropped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Several changes in a row (a note and its translation) become one refresh.
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => changed(), 250);
    };

    const join = async () => {
      await supabase.realtime.setAuth();
      if (disposed) return;
      channel = supabase
        .channel(`jar:${spaceId}`, { config: { private: true } })
        .on("broadcast", { event: "changed" }, soon)
        .subscribe((status) => {
          if (status === "SUBSCRIBED" && dropped) {
            dropped = false;
            soon();
          }
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") dropped = true;
        });
    };
    void join();

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 15_000) soon();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [spaceId]);
}
