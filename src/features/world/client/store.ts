"use client";

/**
 * The world on this screen: the last state the database returned, replaced
 * whole by each action's answer or a live re-read. No game logic lives
 * here. An older state (a re-read that crossed an action's answer) never
 * replaces a newer one. Components subscribe to the slice they draw, so a
 * watering re-renders that plant and the HUD, not the scene.
 */
import { useCallback, useSyncExternalStore } from "react";
import { isNewer, type WorldState } from "../model";

export class WorldStore {
  private listeners = new Set<() => void>();

  constructor(private current: WorldState) {}

  get state(): WorldState {
    return this.current;
  }

  get version(): number {
    return this.current.world.version;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Takes `next` if it is at least as new as what is shown; returns whether it did. */
  replace(next: WorldState): boolean {
    if (!isNewer(this.current, next)) return false;
    this.current = next;
    this.listeners.forEach((listener) => listener());
    return true;
  }
}

/**
 * A slice of the world. `select` must return something taken from the state
 * (not a new object or array built each call), so it stays the same
 * reference until that slice changes.
 */
export function useWorld<T>(store: WorldStore, select: (state: WorldState) => T): T {
  const read = useCallback(() => select(store.state), [store, select]);
  return useSyncExternalStore(store.subscribe, read, read);
}
