/**
 * Our Little World in pixel art: the rendering rules, as pure data and math.
 * (docs/PIXEL_ART_STYLE_GUIDE.md; the foundation is described in its §16.)
 *
 * This module imports nothing, so the unit tests and the art tools load it
 * directly with Node. Everything here is a rule the compositor, the stage and
 * the tools must agree on: layers and depth order, asset categories and size
 * budgets, whole-pixel transforms and whole-pixel scaling.
 */

/* ----------------------------------------------------------------- canvas */

/** Every scene is 400 × 225 art pixels; one art pixel is 4 scene units. */
export const ART_W = 400;
export const ART_H = 225;
export const SCENE_UNIT = 4;

/** Scene units (features/world/scene/*.ts) to whole art pixels. */
export const toArt = (units: number) => Math.round(units / SCENE_UNIT);

/* ----------------------------------------------------------------- layers */

/**
 * Back to front. `objects`, `plants` and `creatures` share one depth band:
 * they are sorted together by the row their foot stands on, so a creature
 * walks in front of a bench below it and behind one above it. Within the same
 * row the order is objects, then plants, then creatures.
 */
export const LAYERS = ["background", "backdrop", "ground", "groundDecor", "objects", "plants", "creatures", "foreground", "effects"] as const;
export type Layer = (typeof LAYERS)[number];

/** Layers sorted by foot row (the depth band). */
export const DEPTH_BAND: readonly Layer[] = ["objects", "plants", "creatures"];

const BAND_RANK = LAYERS.indexOf("objects");
/** A layer's place in the drawing order (the depth band's layers share one). */
export const layerRank = (layer: Layer) => (DEPTH_BAND.includes(layer) ? BAND_RANK : LAYERS.indexOf(layer));

export type Sortable = { layer: Layer; x: number; y: number; z?: number; seq?: number };

/**
 * The drawing order: layer, then (in the depth band) foot row, then the
 * band's kind order, then an explicit nudge `z`, then x, then insertion order,
 * so the order is total and stable.
 */
export function compareDepth(a: Sortable, b: Sortable): number {
  const ra = layerRank(a.layer);
  const rb = layerRank(b.layer);
  if (ra !== rb) return ra - rb;
  if (DEPTH_BAND.includes(a.layer)) {
    if (a.y !== b.y) return a.y - b.y;
    const ka = DEPTH_BAND.indexOf(a.layer);
    const kb = DEPTH_BAND.indexOf(b.layer);
    if (ka !== kb) return ka - kb;
  }
  const za = a.z ?? 0;
  const zb = b.z ?? 0;
  if (za !== zb) return za - zb;
  if (a.x !== b.x) return a.x - b.x;
  return (a.seq ?? 0) - (b.seq ?? 0);
}

export const sortByDepth = <T extends Sortable>(items: readonly T[]): T[] =>
  items.map((item, seq) => ({ item, key: { ...item, seq: item.seq ?? seq } })).sort((a, b) => compareDepth(a.key, b.key)).map((e) => e.item);

/* ------------------------------------------------------------- categories */

/** Where hand-finished art is filed (art/world/<category>/) and how it is chunked. */
export const CATEGORIES = [
  "environment", // buildings and set pieces: the cottage, the hearth, the Heartwood's stages
  "terrain", // drawn ground pieces: stepping stones, bed edging, path tiles (most terrain is generated)
  "trees", // drawn trees and trunks (canopies are usually generated)
  "plants", // garden species that are not flowers (lavender, ferns, reeds)
  "flowers", // flowering species, one file per species, growth stages as states
  "furniture", // the house's furnishings
  "decorations", // garden decorations, keepsakes, bouquets, milestones
  "creatures", // birds, rabbits, the stag…
  "interactive", // things you use that aren't decorations: the watering can, the gate, the notes board
  "effects", // fire, rain, glints, sparkles, the welcome's motes (animations live here when they stand alone)
  "ui", // illustrations outside a scene: achievement and collection icons (M-3)
] as const;
export type Category = (typeof CATEGORIES)[number];

export const SCALES = ["exterior", "interior", "ui"] as const;
export type Scale = (typeof SCALES)[number];

/** The largest drawn size per scale before a warning (guide §4). */
export const SIZE_BUDGET: Record<Scale, { w: number; h: number }> = {
  exterior: { w: 64, h: 48 },
  interior: { w: 112, h: 96 },
  ui: { w: 32, h: 32 },
};

/** Pixels per metre at each scene scale (guide §4): the yardsticks. */
export const PX_PER_METRE: Record<Exclude<Scale, "ui">, number> = { exterior: 10, interior: 36 };

/* ------------------------------------------------------------- transforms */

/**
 * The only rotations pixel art survives: mirror images and quarter turns.
 * Any other angle is a separate drawing (a frame or a state), never a
 * runtime rotation.
 */
export const TRANSFORMS = ["none", "flipX", "flipY", "rot90", "rot180", "rot270"] as const;
export type Transform = (typeof TRANSFORMS)[number];

/** A w × h picture's size after a transform. */
export function transformedSize(t: Transform, w: number, h: number) {
  return t === "rot90" || t === "rot270" ? { w: h, h: w } : { w, h };
}

/** Where pixel (x, y) of a w × h picture lands after a transform. */
export function transformPoint(t: Transform, x: number, y: number, w: number, h: number): { x: number; y: number } {
  switch (t) {
    case "flipX": return { x: w - 1 - x, y };
    case "flipY": return { x, y: h - 1 - y };
    case "rot90": return { x: h - 1 - y, y: x }; // a quarter turn clockwise
    case "rot180": return { x: w - 1 - x, y: h - 1 - y };
    case "rot270": return { x: y, y: w - 1 - x };
    default: return { x, y };
  }
}

/* ---------------------------------------------------------------- scaling */

/**
 * The CSS size of one art pixel: the largest whole number of device pixels
 * that fits (never a fraction of a device pixel, so nothing blurs on 2× and
 * 3× screens), at least one. `pan` fits the height only (phones pan sideways).
 */
export function fitScale(frameW: number, frameH: number, artW: number, artH: number, dpr: number, pan: boolean): number {
  const byH = Math.floor((frameH * dpr) / artH);
  const byW = Math.floor((frameW * dpr) / artW);
  const device = Math.max(1, pan ? byH : Math.min(byH, byW));
  return device / dpr;
}

/** Phones pan when the frame is narrower than this and taller than the scene's ratio. */
export const PAN_BELOW = 640;
export const shouldPan = (frameW: number, frameH: number, artW: number, artH: number) => frameW < PAN_BELOW && frameH / frameW > artH / artW;

/** The smallest touch target, in CSS pixels, and in art pixels at a given scale. */
export const MIN_TOUCH = 44;
export const minTouchArt = (cssPerArtPx: number) => Math.ceil(MIN_TOUCH / Math.max(cssPerArtPx, 0.25));
