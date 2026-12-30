/** How much of the place a small picture must show: kept apart from the renderer, which loads later. */
import { heightAt, type GrowthConfig } from "./growth";

/** Art pixels to keep in view either side of the foot, above it and below it. */
export type Safe = { half: number; above: number; below: number };

/** Close enough that even the sapling can be seen. */
export function portraitSafe(growth: GrowthConfig, cycles: number): Safe {
  const height = heightAt(growth, cycles);
  return { half: 34 + height * 0.42, above: 42 + height * 0.98, below: 16 + height * 0.08 };
}
