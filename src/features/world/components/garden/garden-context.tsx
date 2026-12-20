"use client";

/**
 * What the garden's pieces share: the world store, the catalog and
 * dictionary, who is who, what is selected, the mode (playing, moving a
 * plant, decorating), and `run`, the one way an action is sent.
 *
 * `run` sends one action at a time (a second tap while one is on its way
 * does nothing, so nothing is planted or bought twice by accident), puts the
 * world the database answered in the store, and reports what it brought
 * (dewdrops, XP, a level, achievements) as passing notes. Refusals become a
 * message in the open panel; after "conflict" or anything that means the
 * screen was behind, the world is re-read.
 */
import { createContext, use, useSyncExternalStore } from "react";
import type { Locale } from "@/i18n/config";
import type { WorldCatalog } from "../../catalog";
import type { DiscoveryId, PlotId, SpeciesId } from "../../constants";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldState } from "../../model";
import type { PlaceId } from "../../scene/meadow";
import type { WorldError, WorldResult } from "../../types";
import type { WorldStore } from "../../client/store";

export type Person = { id: string; name: string; ink: 1 | 2 };

export type Selection =
  | { kind: "plant"; id: string }
  | { kind: "slot"; plot: PlotId; slot: number }
  | { kind: "lockedPlot"; plot: PlotId }
  | { kind: "place"; place: PlaceId }
  | { kind: "decor"; id: string }
  | { kind: "today" }
  | { kind: "level" }
  | { kind: "dew" }
  | { kind: "puzzle" }
  | { kind: "history" }
  | { kind: "shop"; bought?: string }
  | { kind: "found"; id: DiscoveryId; seed: SpeciesId | null };

export type Mode = { kind: "play" } | { kind: "move"; plant: string } | { kind: "edit" };

export type ActionName = "plant" | "water" | "dew" | "move" | "remove" | "buy" | "arrange" | "discover" | "reload" | "puzzle" | "paint" | "restore";

export type { Note } from "../shared/use-world-run";
import type { Note } from "../shared/use-world-run";

export type GardenValue = {
  store: WorldStore;
  catalog: WorldCatalog;
  w: WorldDictionary;
  locale: Locale;
  me: Person;
  partner: Person | null;
  selection: Selection | null;
  select: (next: Selection | null, opener?: HTMLElement | null) => void;
  mode: Mode;
  setMode: (next: Mode) => void;
  pending: ActionName | null;
  /** The last refusal, for the open panel. */
  error: string | null;
  run: (
    name: ActionName,
    send: () => Promise<WorldResult<WorldState>>,
    after?: (next: WorldState, previous: WorldState) => void,
  ) => Promise<boolean>;
  effects: Effects;
  /** A name for a member id: "You", the partner's name, or a fallback. */
  nameOf: (userId: string | null) => string;
  /** A passing note over the garden (rewards, confirmations). */
  note: (text: string, tone: Note["tone"]) => void;
};

const GardenContext = createContext<GardenValue | null>(null);
export const GardenProvider = GardenContext.Provider;

export function useGarden(): GardenValue {
  const value = use(GardenContext);
  if (!value) throw new Error("useGarden must be used inside the garden");
  return value;
}

/* --------------------------------------------------------------- effects */

export type EffectKind = "water" | "planted" | "bloom" | "sparkle" | "shake";
export type Effect = { kind: EffectKind; nonce: number };

/**
 * Short visual answers to an action (droplets on a plant, a planting
 * settle, a sparkle), keyed by what they happen to. Each thing subscribes to
 * its own key, so an effect re-renders only that thing.
 */
export class Effects {
  private byKey = new Map<string, Effect>();
  private listeners = new Map<string, Set<() => void>>();
  private nonce = 0;

  emit(key: string, kind: EffectKind) {
    this.nonce += 1;
    this.byKey.set(key, { kind, nonce: this.nonce });
    this.listeners.get(key)?.forEach((listener) => listener());
  }

  get(key: string): Effect | undefined {
    return this.byKey.get(key);
  }

  subscribe(key: string, listener: () => void) {
    const set = this.listeners.get(key) ?? new Set();
    set.add(listener);
    this.listeners.set(key, set);
    return () => {
      set.delete(listener);
    };
  }
}

export function useEffectOn(effects: Effects, key: string): Effect | undefined {
  return useSyncExternalStore(
    (listener) => effects.subscribe(key, listener),
    () => effects.get(key),
    () => undefined,
  );
}

export type { WorldError };
