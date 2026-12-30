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

export const heightAt = (g: GrowthConfig, cycles: number) => g.seed_height + g.reach * Math.pow(cycles / (cycles + g.half), g.ease);

export const girthAt = (g: GrowthConfig, cycles: number) => 1 + g.girth * Math.pow(heightAt(g, cycles), g.girth_ease);

/** How grown something born on cycle `born` is: 0 before, then towards 1. */
export const ripeness = (cycles: number, born: number, tau: number) => (cycles <= born ? 0 : 1 - Math.exp(-(cycles - born) / tau));
