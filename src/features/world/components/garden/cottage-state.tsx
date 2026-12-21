"use client";

/**
 * The cottage in the Meadow, as the house stands: whether a fire burns (the
 * chimney smokes). The wear itself is drawn by the pixel Meadow
 * (pixel/scenes/meadow.ts) from the outside projects still to finish.
 */
import { useEffect, useState } from "react";
import { useWorld } from "../../client/store";
import { isBurning } from "../../house/look";
import type { WorldState } from "../../model";
import { useGarden } from "./garden-context";

const selectHouse = (s: WorldState) => s.house;

/** Whether a fire burns in any room now (the chimney smokes), re-checked when it goes out. */
export function useFireBurning(): boolean {
  const { store } = useGarden();
  const house = useWorld(store, selectHouse);
  const [now, setNow] = useState(() => Date.now());
  const until = house.rooms.reduce<number | null>((max, r) => {
    const t = r.fire_until ? new Date(r.fire_until).getTime() : null;
    return t && (!max || t > max) ? t : max;
  }, null);
  useEffect(() => {
    if (!until) return;
    const wait = until - Date.now() + 500;
    if (wait <= 0 || wait > 2 ** 31 - 1) return;
    const t = window.setTimeout(() => setNow(Date.now()), wait);
    return () => window.clearTimeout(t);
  }, [until]);
  return house.rooms.some((r) => isBurning(r.fire_until, now));
}
