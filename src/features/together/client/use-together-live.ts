"use client";

/**
 * Keeps Together current while it is open.
 *
 * - Check-ins and the bucket list: rows both of you can read, so
 *   postgres_changes (useLiveRefresh) refreshes the page when either changes.
 * - Daily Connection and the card table: your partner's answer is hidden
 *   from you until you answer, so a row change can't tell you "they have
 *   answered". The database announces "something changed" on the private
 *   `together:{space}` topic instead (only members can join it), and each
 *   part re-reads itself through its function, which applies the reveal rule.
 *   A part also re-reads when the tab comes back after a while.
 *
 * One channel serves every part of the page: joining a topic twice on the
 * same connection would close the first join.
 */
import { useEffect, useEffectEvent } from "react";
import { joinChannel } from "@/lib/realtime/join-channel";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";

const DEBOUNCE_MS = 200;
const STALE_AFTER_MS = 15_000;

type What = "connection" | "cards";
type Listener = { what: What; run: () => void };

const listeners = new Map<string, Set<Listener>>();
const leaves = new Map<string, () => void>();

function notify(spaceId: string, what: What | "all") {
  for (const listener of listeners.get(spaceId) ?? []) {
    if (what === "all" || listener.what === what) listener.run();
  }
}

function subscribe(spaceId: string, listener: Listener): () => void {
  let set = listeners.get(spaceId);
  if (!set) {
    set = new Set();
    listeners.set(spaceId, set);
    leaves.set(
      spaceId,
      joinChannel(
        (supabase) =>
          supabase
            .channel(`together:${spaceId}`, { config: { private: true } })
            .on("broadcast", { event: "connection" }, () => notify(spaceId, "connection"))
            .on("broadcast", { event: "cards" }, () => notify(spaceId, "cards")),
        () => notify(spaceId, "all"),
      ),
    );
  }
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) {
      listeners.delete(spaceId);
      leaves.get(spaceId)?.();
      leaves.delete(spaceId);
    }
  };
}

/** Refreshes the page when check-ins or bucket-list items change. */
export function useTogetherTable(name: string, spaceId: string, table: string, knownIds: readonly string[]) {
  useLiveRefresh(`together-${name}`, spaceId, [table], knownIds);
}

/** Calls `onChange` when the space's `what` ("connection" or "cards") changes. */
export function useTogetherSignal(spaceId: string, what: What, onChange: () => void) {
  const changed = useEffectEvent(onChange);

  useEffect(() => {
    let timer: number | undefined;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => changed(), DEBOUNCE_MS);
    };
    const unsubscribe = subscribe(spaceId, { what, run: soon });

    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_MS) soon();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
    };
  }, [spaceId, what]);
}
