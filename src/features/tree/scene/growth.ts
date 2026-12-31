/**
 * From growth cycles to dimensions: pure functions of the database's own
 * numbers (tree_settings.growth). The database decides how many cycles there
 * have been; this only says what that many look like. Every curve rises for
 * ever and slows as it goes, so there is always a little more to come.
 */
export type GrowthConfig = {
  /** The planted sapling's height, in art pixels. */
  seed_height: number;
  /** How much taller it can ever become. */
  reach: number;
  /** Cycles to come about half way. */
  half: number;
  ease: number;
  girth: number;
  girth_ease: number;
  /** Cycles for something new to fill out. */
  ripen: { limb: number; twig: number; root: number };
};

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

const vigour = (g: GrowthConfig, cycles: number) => g.reach * Math.pow(cycles / (cycles + g.half), g.ease);

/** It is a spreading tree: a fifth of what it could add upwards goes into its boughs and its trunk instead. */
export const heightAt = (g: GrowthConfig, cycles: number) => g.seed_height + 0.8 * vigour(g, cycles);

export const girthAt = (g: GrowthConfig, cycles: number) => 1 + 1.2 * g.girth * Math.pow(g.seed_height + vigour(g, cycles), g.girth_ease);

/** How far the crown reaches to either side: a slim young tree that spreads as it ages, and stays whole on a phone. */
export const spreadAt = (g: GrowthConfig, cycles: number) => {
  const reach = heightAt(g, cycles) * (0.4 + 0.2 * ripeness(cycles, 0, 420));
  return reach < 84 ? reach : 84 + (reach - 84) * 0.42;
};

/** How much light an old tree keeps under its leaves: none at first, all of it after some four years. */
export const innerLight = (cycles: number) => clamp((cycles - 150) / 1250) ** 0.7;

/** How grown something born on cycle `born` is: 0 before, then towards 1. */
export const ripeness = (cycles: number, born: number, tau: number) => (cycles <= born ? 0 : 1 - Math.exp(-(cycles - born) / tau));
