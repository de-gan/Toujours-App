/**
 * The Meadow's geometry: one composition, 1600 × 900 scene units, the
 * ground plane seen from a little above. Everything interactive has a box
 * here, and the drawing is made to these boxes, so the scene stays one
 * picture at every size: it is scaled as a whole, never stretched.
 *
 * - Desktop: the scene is fitted whole into its frame.
 * - Phones: the scene is fitted to the frame's height and pans sideways,
 *   so a tap area is never smaller than at 0.6 scale (an iPhone SE): every
 *   box is at least MIN_TAP units, which is 44 CSS px there.
 *
 * Boxes never overlap (tests/unit/world-meadow.test.mjs), and each plot has
 * exactly as many slots as the database gives it room for.
 *
 * Only type imports: the unit tests load this file directly with Node.
 */
import type { PlotId, SlotId, SpotId } from "../constants";

export const SCENE = { width: 1600, height: 900, horizon: 430 } as const;

/** 44 CSS px at the smallest scale the phone layout reaches (0.6). */
export const MIN_TAP = 74;

/** Where the phone layout starts its sideways pan: the heart of the garden. */
export const PHONE_FOCUS_X = 760;

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** A place that stands on the ground: centred on `cx`, its foot at `base`. */
export type Footprint = { cx: number; base: number; width: number; height: number };

export const boxOf = (f: Footprint): Box => ({
  x0: f.cx - f.width / 2,
  x1: f.cx + f.width / 2,
  y0: f.base - f.height,
  y1: f.base,
});

export type PlotKind = "bed" | "pond" | "orchard";

export type PlotGeometry = {
  kind: PlotKind;
  /** One per slot, in slot order (slot 0 first). */
  slots: Footprint[];
  /** The bed itself (soil, the pond's water, the orchard's grass), for drawing. */
  ground: Box;
};

const row = (x0: number, base: number, count: number, pitch: number, height: number): Footprint[] =>
  Array.from({ length: count }, (_, i) => ({ cx: x0 + pitch / 2 + i * pitch, base, width: pitch, height }));

const BED_PITCH = 76;
const BED_HEIGHT = 130;

export const PLOTS: Record<PlotId, PlotGeometry> = {
  "meadow-bed-1": {
    kind: "bed",
    slots: row(40, 610, 5, BED_PITCH, BED_HEIGHT),
    ground: { x0: 34, y0: 582, x1: 426, y1: 628 },
  },
  "meadow-bed-2": {
    kind: "bed",
    slots: row(600, 650, 5, BED_PITCH, BED_HEIGHT),
    ground: { x0: 594, y0: 622, x1: 986, y1: 668 },
  },
  "meadow-bed-3": {
    kind: "bed",
    slots: row(220, 860, 4, BED_PITCH, BED_HEIGHT),
    ground: { x0: 214, y0: 832, x1: 530, y1: 878 },
  },
  "meadow-pond": {
    kind: "pond",
    slots: [1060, 1160, 1260].map((cx) => ({ cx, base: 790, width: 90, height: 90 })),
    ground: { x0: 920, y0: 680, x1: 1420, y1: 842 },
  },
  "meadow-orchard": {
    kind: "orchard",
    slots: [600, 740].map((cx) => ({ cx, base: 470, width: 120, height: 250 })),
    ground: { x0: 530, y0: 440, x1: 810, y1: 492 },
  },
  "meadow-bed-4": {
    kind: "bed",
    slots: row(1250, 600, 4, BED_PITCH, BED_HEIGHT),
    ground: { x0: 1244, y0: 572, x1: 1560, y1: 618 },
  },
};

/** Where decorations stand. A decoration is drawn standing on its slot's foot. */
export const DECOR_SLOTS: Record<SlotId, Footprint> = {
  "meadow-porch": { cx: 495, base: 520, width: 90, height: 120 },
  "meadow-path-1": { cx: 600, base: 800, width: 100, height: 150 },
  "meadow-path-2": { cx: 520, base: 650, width: 90, height: 110 },
  "meadow-gate": { cx: 730, base: 895, width: 110, height: 160 },
  "meadow-lawn-1": { cx: 1090, base: 620, width: 110, height: 130 },
  "meadow-lawn-2": { cx: 590, base: 895, width: 90, height: 95 },
  "meadow-oak": { cx: 1205, base: 470, width: 90, height: 150 },
  "meadow-fence-line": { cx: 110, base: 890, width: 180, height: 90 },
  "meadow-pond-edge": { cx: 1470, base: 740, width: 100, height: 110 },
  "meadow-pond-water": { cx: 1360, base: 815, width: 90, height: 76 },
  "meadow-corner": { cx: 1530, base: 890, width: 90, height: 120 },
  "meadow-centre": { cx: 870, base: 800, width: 110, height: 130 },
};

/** The scene's own places, each opening its panel. */
export const PLACES = {
  cottage: { x0: 60, y0: 170, x1: 400, y1: 470 },
  oak: { x0: 1260, y0: 90, x1: 1540, y1: 440 },
  /** The water outside the lotus slots (the whole pond while it is locked: see LOCKED_POND). */
  pond: { x0: 930, y0: 700, x1: 1010, y1: 815 },
} as const satisfies Record<string, Box>;
export type PlaceId = keyof typeof PLACES;

/** Where the day's discovery may be hidden. */
export const SPOTS: Record<SpotId, { x: number; y: number }> = {
  sky: { x: 830, y: 140 },
  roof: { x: 310, y: 120 },
  hill: { x: 480, y: 330 },
  grass: { x: 995, y: 450 },
  reeds: { x: 960, y: 862 },
  fence: { x: 110, y: 760 },
};
export const SPOT_SIZE = 76;

export const spotBox = (spot: SpotId): Box => {
  const { x, y } = SPOTS[spot];
  return { x0: x - SPOT_SIZE / 2, x1: x + SPOT_SIZE / 2, y0: y - SPOT_SIZE / 2, y1: y + SPOT_SIZE / 2 };
};

/** The tap area of a whole plot (shown while the plot is locked, in place of its slots). */
export function plotBox(plot: PlotGeometry): Box {
  const boxes = plot.slots.map(boxOf);
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

/** A box as CSS percentages of the scene, for absolute placement. */
export function boxStyle(box: Box) {
  return {
    left: `${(box.x0 / SCENE.width) * 100}%`,
    top: `${(box.y0 / SCENE.height) * 100}%`,
    width: `${((box.x1 - box.x0) / SCENE.width) * 100}%`,
    height: `${((box.y1 - box.y0) / SCENE.height) * 100}%`,
  };
}

/** Every tap area of the scene at once (slots, places, spots), for the tests. */
export function allTapBoxes(): { id: string; box: Box }[] {
  return [
    ...Object.entries(PLOTS).flatMap(([id, plot]) => plot.slots.map((s, i) => ({ id: `${id}#${i}`, box: boxOf(s) }))),
    ...Object.entries(DECOR_SLOTS).map(([id, f]) => ({ id, box: boxOf(f) })),
    ...Object.entries(PLACES).map(([id, box]) => ({ id, box })),
    ...Object.keys(SPOTS).map((id) => ({ id: `spot:${id}`, box: spotBox(id as SpotId) })),
  ];
}

export const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
