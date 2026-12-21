"use client";

/**
 * The one way a world page sends an action: one at a time (a second tap
 * while one is on its way does nothing, so nothing is bought twice by
 * accident), the database's answer into the store, and what it brought
 * (dewdrops, XP, a level, achievements) as passing notes. A refusal becomes
 * `error` for the open panel; after one that means the screen was behind,
 * the world is re-read. The garden and the house both use it.
 */
import { useCallback, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { plural } from "@/i18n/format";
import { loadWorld } from "../../actions";
import type { WorldStore } from "../../client/store";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldState } from "../../model";
import type { WorldResult } from "../../types";
import { STALE } from "./world-hooks";

export type Note = { id: number; text: string; tone: "reward" | "news" | "error" };

export type Run<Name extends string> = (
  name: Name,
  send: () => Promise<WorldResult<WorldState>>,
  after?: (next: WorldState, previous: WorldState) => void,
) => Promise<boolean>;

export function useWorldRun<Name extends string>({ store, w, locale, preview }: { store: WorldStore; w: WorldDictionary; locale: Locale; preview: boolean }) {
  const [pending, setPending] = useState<Name | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const busy = useRef(false);

  const note = useCallback((text: string, tone: Note["tone"]) => {
    const id = Date.now() + Math.random();
    setNotes((current) => [...current.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setNotes((current) => current.filter((n) => n.id !== id)), 3_200);
  }, []);

  const run = useCallback<Run<Name>>(
    async (name, send, after) => {
      if (busy.current || preview) return false;
      busy.current = true;
      setPending(name);
      setError(null);
      const previous = store.state;
      try {
        const result = await send();
        if (!result.ok) {
          setError(w.errors[result.error]);
          if (STALE.has(result.error)) {
            const fresh = await loadWorld();
            if (fresh.ok) store.replace(fresh.data);
          }
          return false;
        }
        const next = result.data;
        store.replace(next);
        // What it brought, as passing notes (the amounts are the database's).
        const dew = next.world.dewdrops - previous.world.dewdrops;
        const xp = next.world.xp - previous.world.xp;
        if (dew > 0) note(plural(w.garden.rewards.dew, dew, locale), "reward");
        if (xp > 0) note(w.garden.rewards.xp.replace("{count}", String(xp)), "reward");
        if (next.world.level > previous.world.level) note(w.garden.rewards.level.replace("{level}", String(next.world.level)), "news");
        const had = new Set(previous.achievements.map((a) => a.id));
        for (const a of next.achievements) if (!had.has(a.id)) note(w.achievements[a.id].name, "news");
        after?.(next, previous);
        return true;
      } finally {
        busy.current = false;
        setPending(null);
      }
    },
    [store, w, locale, note, preview],
  );

  return { run, pending, error, setError, notes, note };
}
