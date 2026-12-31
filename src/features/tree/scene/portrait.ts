/** How much of the place a small picture must show: kept apart from the renderer, which loads later. */
import { heightAt, type GrowthConfig } from "./growth";
import type { Extra } from "./scene";

/** Art pixels to keep in view either side of the foot, above it and below it. */
export type Safe = { half: number; above: number; below: number };

/** Close enough that even the sapling can be seen. */
export function portraitSafe(growth: GrowthConfig, cycles: number): Safe {
  const height = heightAt(growth, cycles);
  return { half: 26 + height * 0.56, above: 42 + height * 0.98, below: 16 + height * 0.08 };
}

/** Close to whoever is by the tree, with the whole tree still in view: for choosing a character on a phone. */
export function companySafe(growth: GrowthConfig, cycles: number, extras: readonly Extra[]): Safe {
  const safe = portraitSafe(growth, cycles);
  for (const { x, y, moves } of extras) {
    if (!moves) continue;
    const { box } = moves;
    safe.half = Math.max(safe.half, Math.abs(x + box.x), Math.abs(x + box.x + box.w));
    safe.above = Math.max(safe.above, -(y + box.y));
    safe.below = Math.max(safe.below, y + box.y + box.h);
  }
  return safe;
}
