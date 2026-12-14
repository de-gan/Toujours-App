"use client";

/**
 * Hears when the viewer's own Home layout is saved or restored elsewhere (their
 * other devices), through Realtime on home_layouts. RLS only lets the owner
 * read the row, so only their own changes ever arrive; the filter keeps the
 * channel to that one row. A restore removes the row: deletes can't be
 * filtered, so they are matched by the key (user_id) Realtime sends.
 *
 * `onChange` gets the new updated_at (null after a restore), so the caller
 * can tell its own saves from someone else's; undefined when the channel
 * comes back after dropping and anything may have changed.
 */
import { useEffect, useEffectEvent } from "react";
import { joinChannel } from "@/lib/realtime/join-channel";

type Row = { user_id?: string; updated_at?: string };

export function useLayoutLive(userId: string, onChange: (updatedAt: string | null | undefined) => void) {
  const changed = useEffectEvent(onChange);

  useEffect(() => {
    const filter = `user_id=eq.${userId}`;
    const onSaved = (payload: { new: Row }) => changed(payload.new.updated_at ?? null);
    const onRemoved = (payload: { old: Row }) => {
      if (payload.old.user_id === userId) changed(null);
    };
    return joinChannel(
      (supabase) =>
        supabase
          .channel(`home-layout:${userId}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "home_layouts", filter }, onSaved)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "home_layouts", filter }, onSaved)
          .on("postgres_changes", { event: "DELETE", schema: "public", table: "home_layouts" }, onRemoved),
      // Back after a drop: whatever was missed is read again.
      () => changed(undefined),
    );
  }, [userId]);
}
