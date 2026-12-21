/**
 * The Grove's palette (W-3: the world's scene colours are its own). The
 * Grove shares the Meadow's light (upper left), shadow and leaf family, and
 * leans greener and deeper: it is a wood, not a lawn. See
 * docs/our-little-world/art-direction.md, "The Heartwood".
 *
 * Only data: the unit tests may load this file.
 */

/** Bark: the Meadow oak's browns, with a silvered light for the old tree. */
export const BARK = { dark: "#574030", body: "#6b5039", light: "#857059", silver: "#9a8b78", groove: "#47352a" } as const;

/** Leaves by age: fresh and bright when young, deep and settled when grown. */
export const CROWN_TONES = {
  young: { dark: "#4f7348", body: "#638a55", light: "#8db270", glint: "#a9c98a" },
  grown: { dark: "#40593f", body: "#4f6c4c", light: "#6a8b62", glint: "#8fae7a" },
} as const;
export type CrownTone = { dark: string; body: string; light: string; glint: string };

/** The fifth stage's crown catches the light like gold. */
export const GOLD = { glint: "#e2cf86", warm: "#b8b16a" } as const;

/** The wood around the clearing, nearer is deeper. */
export const WOOD = {
  far: "#9fb49b",
  farLight: "#b6c6ae",
  farBase: "#93a98e",
  mid: "#4a6449",
  midBody: "#567257",
  midLight: "#6d8b65",
  trunk: "#5b4b3c",
  trunkShade: "#4a3d31",
} as const;

/** The ground, from the far edge of the clearing to the near one, and its sunlit heart. */
export const GROUND = {
  far: "#8ea575",
  mid: "#84a06c",
  near: "#779360",
  clearing: "#9cb484",
  sunlit: "#a9be8f",
  moss: "#6f9152",
  mossLight: "#8aab64",
} as const;

export const WATER = { body: "#8fb7c2", deep: "#78a3b0", light: "#c3dde1", bank: "#b6bf9c" } as const;
export const STONE = { body: "#a39b8b", light: "#cbc4b5", dark: "#857d6f" } as const;
export const EARTH = { path: "#cdb98f", pathLight: "#dccba3", pathShade: "#b9a47b" } as const;

/** What glows, above the night tint. */
export const GLOW = { stone: "#bfe9dc", vein: "#c9f0e0", lantern: "#ffd98f", firefly: "#f6ec9a", moon: "#e9eefb", light: "#ffe7b0" } as const;

/** The ground shadow under everything that stands, as in the Meadow. */
export const SHADOW = { fill: "#2c3a23", opacity: 0.22 } as const;
