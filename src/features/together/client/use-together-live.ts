"use client";

/**
 * Keeps Together current while it is open.
 *
 * Subscribes to Realtime changes on mood_checkins and bucket_list_items for
 * this space. Realtime applies the subscriber's RLS to inserts and updates,
 * so a partner's private mood never arrives. Deletes can't be filtered by
 * space (only the row id is sent), so they are matched against ids already
 * on screen.
 *
 * On a change the page is re-read from the server (router.refresh), which
 * keeps one source of truth: the same RLS-checked queries as the first load.
 * Locations aren't published (the partner can't read the row), so the
 * distance refreshes when the tab comes back into view instead.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const DEBOUNCE_MS = 250;

export function useTogetherLive(spaceId: string, knownIds: readonly string[]) {
  const router = useRouter();
  const known = useRef(new Set(knownIds));
  useEffect(() => {
    known.current = new Set(knownIds);
  }, [knownIds]);

  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => router.refresh(), DEBOUNCE_MS);
    };
    const onDelete = (payload: { old: { id?: string } }) => {
      if (payload.old.id && known.current.has(payload.old.id)) refresh();
    };

    const supabase = getSupabaseBrowserClient();
    const filter = `space_id=eq.${spaceId}`;
    const channel = supabase
      .channel(`together:${spaceId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "mood_checkins", filter }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "mood_checkins", filter }, refresh)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "mood_checkins" }, onDelete)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "bucket_list_items", filter }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "bucket_list_items", filter }, refresh)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "bucket_list_items" }, onDelete)
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [spaceId, router]);
}
