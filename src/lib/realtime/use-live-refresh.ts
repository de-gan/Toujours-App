"use client";

/**
 * Keeps a page current while it is open: re-reads it from the server
 * (router.refresh) when a row of these tables changes in this space, and
 * when the tab comes back into view.
 *
 * Realtime applies the subscriber's RLS to inserts and updates, so a row the
 * viewer can't read never arrives. Deletes can't be filtered by space (only
 * the row id is sent), so they are matched against ids already on screen.
 * Re-reading the page keeps one source of truth: the same RLS-checked
 * queries as the first load.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { joinChannel } from "./join-channel";

const DEBOUNCE_MS = 250;

/**
 * One pending refresh for the whole page: a page can hold several of these
 * hooks on the same table (Home has two on events), and one change should
 * re-read the page once, not once per hook.
 */
let pending: number | undefined;
let users = 0;
function scheduleRefresh(refresh: () => void) {
  window.clearTimeout(pending);
  pending = window.setTimeout(() => {
    pending = undefined;
    refresh();
  }, DEBOUNCE_MS);
}

export function useLiveRefresh(
  /** Names the channel, e.g. "together". */
  name: string,
  spaceId: string,
  tables: readonly string[],
  knownIds: readonly string[],
) {
  const router = useRouter();
  const known = useRef(new Set(knownIds));
  useEffect(() => {
    known.current = new Set(knownIds);
  }, [knownIds]);
  const tableList = tables.join(",");

  useEffect(() => {
    users += 1;
    const refresh = () => scheduleRefresh(() => router.refresh());
    const onDelete = (payload: { old: { id?: string } }) => {
      if (payload.old.id && known.current.has(payload.old.id)) refresh();
    };

    const filter = `space_id=eq.${spaceId}`;
    const leave = joinChannel((supabase) => {
      let channel = supabase.channel(`${name}:${spaceId}`);
      for (const table of tableList.split(",")) {
        channel = channel
          .on("postgres_changes", { event: "INSERT", schema: "public", table, filter }, refresh)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter }, refresh)
          .on("postgres_changes", { event: "DELETE", schema: "public", table }, onDelete);
      }
      return channel;
    }, refresh);

    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      users -= 1;
      // The last one leaving drops a refresh still waiting; others keep it.
      if (users === 0) window.clearTimeout(pending);
      document.removeEventListener("visibilitychange", onVisible);
      leave();
    };
  }, [name, spaceId, tableList, router]);
}
