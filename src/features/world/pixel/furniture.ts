/**
 * The house's furnishings in pixel art (phase 2): one code-drawn form per
 * piece (P-6), in two material ramps. A swatch is a four-tone ramp of the
 * shared palette, so every colour, wood, metal and glaze of a piece is a
 * swap of the same drawing, never a sprite of its own. Drawn assets in the
 * registry ("furniture") replace a form with no code change.
 *
 * Pieces are drawn at the size the room lays them out (scene/house.ts
 * layoutRoom: wider and taller nearer you), so nothing is ever scaled by a
 * fraction: a piece at the front is drawn a few pixels bigger, not stretched.
 * Lit from the upper left, outlined (guide §8) when they stand at least 6 px.
 *
 * Nothing here decides anything: what is lit, which flowers, the tea, the
 * places set and the music come from the snapshot (house/life.ts).
 */
import type { FurnishingId, MaterialPart, SpeciesId, SwatchId } from "../constants";
import { outline } from "./kit";
import type { ColorName } from "./palette";
import { Pix, bayer, rng } from "./pix";
import { generated, type Art, type Light } from "./scene";
import { PETALS } from "./scenes/meadow";

/** A material: four tones, darkest first. */
export type Ramp = readonly [ColorName, ColorName, ColorName, ColorName];

/** Each swatch (SWATCH_IDS) as a ramp of the shared palette. */
export const SWATCH_RAMPS: Record<SwatchId, Ramp> = {
  // wood
  oak: ["wood1", "wood2", "wood3", "wood4"],
  "honey-pine": ["wood2", "wood3", "wood4", "wood5"],
  walnut: ["wood0", "wood1", "wood2", "wood3"],
  "limed-ash": ["plaster1", "plaster2", "plaster3", "plaster4"],
  ebony: ["ink0", "ink1", "ink2", "bark3"],
  // fabric
  oat: ["plaster0", "plaster2", "plaster3", "plaster4"],
  rose: ["rose1", "rose2", "rose3", "rose4"],
  moss: ["grass1", "grass2", "grass3", "grass4"],
  cornflower: ["blue1", "blue2", "blue3", "blue4"],
  mustard: ["gold1", "gold2", "gold3", "butter3"],
  midnight: ["slate0", "slate1", "slate2", "slate3"],
  plum: ["ink2", "lilac0", "lilac1", "lilac2"],
  starlight: ["slate0", "slate1", "slate2", "gold3"],
  // paint
  cream: ["plaster3", "plaster4", "cream1", "cream2"],
  sage: ["sage1", "sage2", "sage3", "sage4"],
  "duck-egg": ["water3", "water4", "water5", "cream2"],
  blush: ["rose2", "rose3", "rose4", "cream2"],
  charcoal: ["ink1", "ink2", "stone0", "stone1"],
  twilight: ["blue0", "blue1", "lilac1", "lilac2"],
  // metal
  brass: ["gold0", "gold2", "gold3", "gold4"],
  iron: ["ink1", "ink2", "slate1", "slate2"],
  copper: ["gold0", "brick2", "brick3", "gold3"],
  // ceramic
  white: ["white1", "white2", "white3", "cream2"],
  celadon: ["sage2", "sage3", "sage4", "cream1"],
  cobalt: ["blue0", "blue1", "blue2", "blue3"],
  terracotta: ["brick1", "brick2", "brick3", "rose3"],
};

/** Each piece as it comes (art/house/materials.ts DEFAULT_MATERIALS, kept in step). */
const DEFAULTS: Record<FurnishingId, Partial<Record<MaterialPart, SwatchId>>> = {
  "settee-linen": { primary: "oat", secondary: "oak" },
  "sofa-camelback": { primary: "moss", secondary: "walnut" },
  "sofa-chesterfield": { primary: "plum", secondary: "walnut" },
  "armchair-wingback": { primary: "oat", secondary: "walnut" },
  "armchair-cane": { primary: "honey-pine", secondary: "oat" },
  "table-coffee": { primary: "oak" },
  "table-side": { primary: "walnut" },
  "bookshelf-tall": { primary: "walnut" },
  "cabinet-record": { primary: "walnut", secondary: "brass" },
  "lamp-floor": { primary: "brass", secondary: "oat" },
  "rug-braided": { primary: "rose", secondary: "oat" },
  "rug-runner": { primary: "cornflower", secondary: "oat" },
  "lamp-sconce": { primary: "brass" },
  "painting-meadow": { primary: "oak" },
  "painting-still-life": { primary: "walnut" },
  "mirror-gilt": { primary: "brass" },
  "clock-wall": { primary: "walnut" },
  "table-farmhouse": { primary: "honey-pine", secondary: "oat" },
  "table-bistro": { primary: "sage" },
  "chair-ladderback": { primary: "honey-pine", secondary: "oat" },
  "chair-spindle": { primary: "duck-egg" },
  "dresser-painted": { primary: "sage", secondary: "white" },
  "cabinet-kitchen": { primary: "cream", secondary: "oak" },
  "shelf-wall": { primary: "oak" },
  "plate-rack": { primary: "honey-pine", secondary: "white" },
  "rail-copper": { primary: "copper" },
  "trolley-herbs": { primary: "iron", secondary: "terracotta" },
  "bed-brass": { primary: "brass", secondary: "oat" },
  "bed-carved": { primary: "oak", secondary: "cornflower" },
  "bedside-table": { primary: "oak" },
  "dresser-chest": { primary: "honey-pine", secondary: "brass" },
  "wardrobe-painted": { primary: "duck-egg", secondary: "brass" },
  "rug-sheepskin": { primary: "oat" },
  "chest-blanket": { primary: "oak", secondary: "rose" },
  "curtains-linen": { primary: "oat" },
  "curtains-velvet": { primary: "midnight", secondary: "brass" },
  "vase-ceramic": { primary: "celadon" },
  "vase-bud": { primary: "white" },
  candles: { primary: "brass" },
  "books-stack": { primary: "rose" },
  "clock-mantel": { primary: "walnut" },
  "lamp-table": { primary: "celadon", secondary: "oat" },
  teapot: { primary: "cobalt" },
  "bowl-fruit": { primary: "white" },
  "table-setting": { primary: "white" },
  kettle: { primary: "copper" },
  canisters: { primary: "white" },
  "plant-trailing": { primary: "terracotta" },
  "plant-fern": { primary: "celadon" },
  "plant-olive": { primary: "terracotta" },
  "wreath-winter": {},
  "garland-summer": { primary: "rose" },
  "lantern-star": { primary: "brass" },
  "frame-butterfly": { primary: "oak" },
  "jar-fireflies": {},
  "music-box": { primary: "walnut" },
  "jug-stoneware": { primary: "terracotta" },
  "vase-crystal": {},
  "bowl-floating": { primary: "white" },
  "board-notes": { primary: "oak" },
};

/** A piece's two ramps: what you chose for each part, or what it came in. */
export function materialRamps(type: FurnishingId, chosen: Partial<Record<MaterialPart, SwatchId>> = {}): { A: Ramp; B: Ramp } {
  const d = DEFAULTS[type] ?? {};
  const a = chosen.primary ?? d.primary ?? "oak";
  const b = chosen.secondary ?? d.secondary ?? d.primary ?? "oak";
  return { A: SWATCH_RAMPS[a], B: SWATCH_RAMPS[b] };
}

/** A swatch's chip colour in the editor: its ramp's middle tone. */
export const swatchTone = (id: SwatchId): ColorName => SWATCH_RAMPS[id][2];

/** A piece's own life (house/life.ts), as the room reads it. */
export type PieceLife = {
  on: boolean;
  flowers: readonly SpeciesId[];
  tea: boolean;
  places: readonly string[];
  playing: boolean;
  note: string | null;
};
export const NO_LIFE: PieceLife = { on: false, flowers: [], tea: false, places: [], playing: false, note: null };

/* ------------------------------------------------------------ the toolkit */

/** A solid block lit from the upper left: light top and left edge, shaded right edge and foot. */
function block(p: Pix, x0: number, y0: number, x1: number, y1: number, R: Ramp, top = 1) {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      let c: ColorName = R[2];
      if (y < y0 + top) c = R[3];
      else if (x === x1 || y === y1) c = R[1];
      else if (x === x0) c = R[3];
      p.set(x, y, c);
    }
  }
}

/** A padded shape: corners rounded off, a light top seam, a shaded foot. */
function pad(p: Pix, x0: number, y0: number, x1: number, y1: number, R: Ramp) {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const corner = (x === x0 || x === x1) && (y === y0 || y === y1);
      if (corner) continue;
      let c: ColorName = R[2];
      if (y === y0 || (x === x0 && y < y1)) c = R[3];
      else if (y === y1 || x === x1) c = R[1];
      p.set(x, y, c);
    }
  }
}

/** Legs: one-pixel posts in the material's shade. */
function legs(p: Pix, xs: number[], y0: number, y1: number, R: Ramp) {
  for (const x of xs) p.vline(x, y0, y1, R[1]);
}

/** A dithered pattern on a region: every other pixel in `c`, for weaves, cane and tufting. */
function weave(p: Pix, x0: number, y0: number, x1: number, y1: number, c: ColorName, density = 0.5) {
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (p.get(x, y) && bayer(x, y) < density) p.set(x, y, c);
}

const BOOKS: ColorName[] = ["wine3", "sage2", "gold3", "blue2", "brick2", "butter2", "leaf2", "lilac2", "rose2"];

/** A row of books standing on a shelf (from x0 to x1, standing on y). */
function bookRow(p: Pix, x0: number, x1: number, y: number, h: number, seed: number, fill = 1) {
  const r = rng(seed);
  let x = x0;
  while (x <= x1 - 1) {
    const w = 1 + Math.floor(r() * 2);
    if (r() > fill) {
      x += w + 1;
      continue;
    }
    const bh = Math.max(2, h - Math.floor(r() * 3));
    const c = BOOKS[Math.floor(r() * BOOKS.length)];
    for (let k = 0; k < w && x + k <= x1; k += 1) p.vline(x + k, y - bh + 1, y, c);
    if (bh > 3) p.set(x, y - bh + 2, "cream1");
    x += w;
  }
}

/** Cut flowers in a vessel, from its mouth (cx, y) up to `height`: the species' own colours. */
export function stems(p: Pix, cx: number, y: number, height: number, flowers: readonly SpeciesId[], spread: number) {
  const n = flowers.length;
  if (!n) return;
  flowers.forEach((s, i) => {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    const hx = Math.round(cx + t * spread * 2);
    const hy = y - height + Math.round(Math.abs(t) * 3) + (i % 2);
    p.line(cx + Math.round(t), y, hx, hy + 1, "leaf2");
    const c = PETALS[s];
    if (s.startsWith("lotus")) {
      p.hline(hx - 1, hx + 1, hy, c.mid);
      p.set(hx, hy - 1, c.light);
      return;
    }
    if (s === "lavender") {
      p.vline(hx, hy - 2, hy, "lilac2");
      p.set(hx, hy - 3, "lilac3");
      return;
    }
    if (s === "sunflower") {
      p.set(hx, hy, "soil1");
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.set(hx + dx, hy + dy, "butter2");
      return;
    }
    p.set(hx, hy, c.mid);
    p.set(hx - 1, hy, c.shade);
    p.set(hx + 1, hy, c.mid);
    p.set(hx, hy - 1, c.light);
  });
}

/** Steam rising from (x, y), frame k of 3. */
function steam(p: Pix, x: number, y: number, k: number) {
  const puffs: [number, number][] = [[0, 0], [1, -2], [0, -4], [-1, -6]];
  puffs.forEach(([dx, dy], i) => {
    const yy = y + dy - k;
    if (i === 3 && k === 2) return;
    p.set(x + dx + ((i + k) % 2), yy, i < 2 ? "white3" : "white2");
  });
}

/** A small flame (candles, a lamp's wick), frame k of 2. */
function flame(p: Pix, x: number, y: number, k: number) {
  p.set(x, y, "flame3");
  p.set(x, y - 1, k ? "flame4" : "flame3");
  if (k) p.set(x, y - 2, "flame4");
}

/* -------------------------------------------------------------- the pieces */

type Draw = {
  /** The piece's box: from l to r, standing on b (its foot), as tall as t (top). */
  l: number;
  r: number;
  t: number;
  b: number;
  cx: number;
  W: number;
  H: number;
  A: Ramp;
  B: Ramp;
  life: PieceLife;
  /** The frame being drawn (0 when still). */
  k: number;
  seed: number;
};

type Form = {
  draw: (p: Pix, d: Draw) => void;
  /** Frames of its animation, when it has one now (lit, steaming, playing). */
  frames?: (life: PieceLife) => number;
  ms?: number;
  /** Its light, relative to the foot, when on. */
  light?: (d: Draw) => Light | null;
  /** No outline (flat things: rugs, curtains lie or hang, the outline is their own). */
  bare?: boolean;
};

const sofa = (back: "plain" | "camel" | "chesterfield") => (p: Pix, d: Draw) => {
  const { l, r, t, b, A, B, H } = d;
  const seat = b - Math.max(3, Math.round(H * 0.2));
  const seatTop = b - Math.round(H * 0.52);
  const arm = Math.max(3, Math.round(d.W * 0.1));
  // the back
  if (back === "camel") {
    for (let x = l + arm - 1; x <= r - arm + 1; x += 1) {
      const u = (x - (l + r) / 2) / ((r - l) / 2);
      const top = Math.round(t + Math.abs(u) * H * 0.22);
      p.vline(x, top, seatTop, top === t ? A[3] : A[2]);
      p.set(x, top, A[3]);
    }
  } else {
    pad(p, l + arm - 1, t, r - arm + 1, seatTop + 1, A);
  }
  if (back === "chesterfield") weave(p, l + arm + 1, t + 2, r - arm - 1, seatTop - 1, A[1], 0.12);
  // the seat cushions
  const mid = Math.round((l + r) / 2);
  pad(p, l + arm, seatTop, mid, seat, A);
  pad(p, mid + 1, seatTop, r - arm, seat, A);
  // arms, rolled on a chesterfield
  pad(p, l, seatTop - (back === "chesterfield" ? 2 : 1), l + arm, seat + 1, A);
  pad(p, r - arm, seatTop - (back === "chesterfield" ? 2 : 1), r, seat + 1, [A[0], A[1], A[1], A[2]]);
  p.hline(l + 1, r - 1, seat + 1, A[0]);
  legs(p, [l + 2, r - 2, ...(d.W > 60 ? [mid] : [])], seat + 2, b, B);
};

const armchair = (wings: boolean) => (p: Pix, d: Draw) => {
  const { l, r, t, b, A, B, H } = d;
  const seatTop = b - Math.round(H * 0.42);
  const seat = b - Math.max(3, Math.round(H * 0.14));
  const arm = Math.max(3, Math.round(d.W * 0.18));
  pad(p, l + arm - 1, t, r - arm + 1, seatTop + 1, A);
  if (wings) {
    pad(p, l + arm - 3, t + 3, l + arm, seatTop, A);
    pad(p, r - arm, t + 3, r - arm + 3, seatTop, [A[0], A[1], A[1], A[2]]);
  }
  pad(p, l + arm, seatTop, r - arm, seat, A);
  pad(p, l, seatTop - 1, l + arm, seat + 1, A);
  pad(p, r - arm, seatTop - 1, r, seat + 1, [A[0], A[1], A[1], A[2]]);
  // a cushion in the second material
  pad(p, Math.round((l + r) / 2) - 2, seatTop - 3, Math.round((l + r) / 2) + 3, seatTop + 1, B);
  legs(p, [l + 1, r - 1], seat + 2, b, B);
};

function caneChair(p: Pix, d: Draw) {
  const { l, r, t, b, A, B, H } = d;
  const seatTop = b - Math.round(H * 0.45);
  const seat = seatTop + 3;
  // the frame and its cane back
  block(p, l + 3, t, r - 3, seatTop, A);
  for (let y = t + 2; y < seatTop - 1; y += 1) for (let x = l + 5; x < r - 4; x += 1) p.set(x, y, bayer(x, y) < 0.5 ? A[3] : A[1]);
  pad(p, l + 3, seatTop - 2, r - 3, seat, B);
  block(p, l, seatTop - 3, l + 2, seat, A);
  block(p, r - 2, seatTop - 3, r, seat, A);
  legs(p, [l + 1, r - 1, l + 5, r - 5], seat + 1, b, A);
}

function table(p: Pix, d: Draw, opts: { round?: boolean; runner?: boolean; drawer?: boolean } = {}) {
  const { l, r, t, b, A, B } = d;
  const thick = Math.max(2, Math.round(d.H * 0.14));
  if (opts.round) {
    p.ellipse(d.cx, t + 1, d.W / 2, 2, (x, y, nx, ny) => (ny < 0 ? A[3] : A[2]));
    p.hline(l + 1, r - 1, t + 3, A[1]);
    p.vline(d.cx, t + 4, b - 2, A[1]);
    p.vline(d.cx + 1, t + 4, b - 2, A[0]);
    p.hline(d.cx - 3, d.cx + 4, b - 1, A[1]);
    p.hline(d.cx - 4, d.cx + 5, b, A[0]);
    return;
  }
  block(p, l, t, r, t + thick, A);
  if (opts.runner) {
    const m = Math.round(d.W * 0.18);
    p.hline(l + m, r - m, t, B[3]);
    for (let y = t + 1; y <= t + thick + 2; y += 1) p.hline(Math.round(d.cx) - 3, Math.round(d.cx) + 3, y, y === t + thick + 2 ? B[1] : B[2]);
  }
  if (opts.drawer) {
    p.hline(l + 2, r - 2, t + thick + 1, A[1]);
    p.set(Math.round(d.cx), t + thick + 2, "gold3");
  }
  if (d.W > 30) p.hline(l + 2, r - 2, t + thick + 1, A[1]);
  if (d.W > 30) p.hline(l + 2, r - 2, t + thick + 2, A[0]);
  legs(p, [l + 1, l + 2, r - 2, r - 1], t + thick + 1, b, A);
  if (d.W > 40) legs(p, [l + 4, r - 4], t + thick + 1, b - 1, [A[0], A[0], A[0], A[0]]);
}

/** A cupboard front: a carcass, its doors or drawers, knobs in the second material. */
function cupboard(p: Pix, d: Draw, opts: { drawers?: number; doors?: number; top?: Ramp; arch?: boolean; plinth?: boolean }) {
  const { l, r, t, b, A, B } = d;
  if (opts.arch) {
    for (let x = l; x <= r; x += 1) {
      const u = (x - d.cx) / (d.W / 2);
      p.vline(x, Math.round(t + u * u * 3), b - 1, x === l ? A[3] : x === r ? A[1] : A[2]);
    }
    p.hline(l + 1, r - 1, t + 3, A[1]);
  } else {
    block(p, l, t, r, b - 1, A, 2);
  }
  if (opts.top) block(p, l - 1, t, r + 1, t + 1, opts.top);
  const inner0 = t + 4;
  const inner1 = b - (opts.plinth === false ? 2 : 4);
  if (opts.drawers) {
    const step = (inner1 - inner0) / opts.drawers;
    for (let i = 1; i < opts.drawers; i += 1) p.hline(l + 2, r - 2, Math.round(inner0 + step * i), A[1]);
    for (let i = 0; i < opts.drawers; i += 1) {
      const y = Math.round(inner0 + step * (i + 0.5));
      p.set(l + Math.round(d.W * 0.3), y, B[3]);
      p.set(r - Math.round(d.W * 0.3), y, B[3]);
    }
  }
  if (opts.doors) {
    const w = (r - l - 3) / opts.doors;
    for (let i = 0; i < opts.doors; i += 1) {
      const x0 = Math.round(l + 2 + w * i);
      const x1 = Math.round(l + 1 + w * (i + 1));
      p.hline(x0, x1 - 1, inner0, A[1]);
      p.vline(x1 - 1, inner0, inner1, A[1]);
      p.hline(x0, x1 - 1, inner1, A[3]);
      p.vline(x0, inner0, inner1, A[3]);
    }
    const ky = Math.round((inner0 + inner1) / 2);
    p.set(Math.round(d.cx) - 1, ky, B[3]);
    p.set(Math.round(d.cx) + 1, ky, B[3]);
  }
  if (opts.plinth !== false) p.hline(l, r, b - 1, A[0]);
  p.set(l + 1, b, A[0]);
  p.set(r - 1, b, A[0]);
}

function bed(p: Pix, d: Draw, carved: boolean) {
  const { l, r, t, b, A, B, H } = d;
  const head = t;
  const mattress = b - Math.round(H * 0.45);
  // the headboard
  if (carved) {
    for (let x = l; x <= r; x += 1) {
      const u = (x - d.cx) / (d.W / 2);
      p.vline(x, Math.round(head + u * u * 4), mattress, x === l ? A[3] : A[2]);
    }
    for (let x = l + 4; x < r - 3; x += 4) p.vline(x, head + 6, mattress - 3, A[1]);
    p.hline(l + 2, r - 2, head + 3, A[3]);
  } else {
    p.hline(l + 1, r - 1, head + 1, A[3]);
    p.hline(l + 1, r - 1, head + 2, A[1]);
    for (let x = l + 4; x < r - 2; x += 5) p.vline(x, head + 3, mattress, A[2]);
    for (const x of [l, r]) {
      p.vline(x, head - 1, b, A[2]);
      p.set(x, head - 2, A[3]);
    }
  }
  // pillows
  const half = Math.round((r - l) / 2);
  pad(p, l + 4, mattress - 3, l + half - 2, mattress + 1, ["white1", "white2", "white3", "cream2"]);
  pad(p, l + half + 2, mattress - 3, r - 4, mattress + 1, ["white1", "white2", "white3", "cream2"]);
  // the quilt, folded back at the top
  for (let y = mattress + 1; y <= b - 3; y += 1) p.hline(l + 1, r - 1, y, y === mattress + 1 ? B[3] : B[2]);
  p.hline(l + 1, r - 1, mattress + 2, "cream2");
  weave(p, l + 2, mattress + 4, r - 2, b - 4, B[1], 0.18);
  p.hline(l + 1, r - 1, b - 2, B[1]);
  // the foot of the frame
  if (!carved) {
    p.hline(l, r, b - 1, A[2]);
    p.hline(l, r, b, A[1]);
  } else block(p, l, b - 2, r, b, A);
}

function pot(p: Pix, cx: number, b: number, w: number, h: number, R: Ramp) {
  for (let y = b - h + 1; y <= b; y += 1) {
    const narrow = Math.round(((y - (b - h)) / h) * 1);
    p.hline(cx - w + narrow, cx + w - 1 - narrow, y, R[2]);
    p.set(cx - w + narrow, y, R[3]);
    p.set(cx + w - 1 - narrow, y, R[1]);
  }
  p.hline(cx - w - 1, cx + w, b - h + 1, R[3]);
}

function fronds(p: Pix, cx: number, base: number, h: number, w: number, seed: number) {
  const r = rng(seed);
  const n = 7;
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.4;
    const len = h * (0.7 + r() * 0.3);
    const ex = cx + Math.cos(a) * w;
    const ey = base + Math.sin(a) * len;
    p.line(cx, base, Math.round(ex), Math.round(ey), i % 2 ? "leaf3" : "leaf2");
    p.set(Math.round(ex), Math.round(ey), "leaf4");
    p.set(Math.round((cx + ex) / 2) + (i % 2 ? 1 : -1), Math.round((base + ey) / 2), "leaf3");
  }
}

/** Glass: a pale body with a light streak, clear of the material ramps. */
const GLASS: Ramp = ["white0", "white1", "water5", "cream2"];

/** The forms, by piece. Floor and surface forms stand on b; wall forms fill their cells. */
const FORMS: Record<FurnishingId, Form> = {
  "settee-linen": { draw: sofa("plain") },
  "sofa-camelback": { draw: sofa("camel") },
  "sofa-chesterfield": { draw: sofa("chesterfield") },
  "armchair-wingback": { draw: armchair(true) },
  "armchair-cane": { draw: caneChair },
  "table-coffee": { draw: (p, d) => table(p, { ...d, t: d.t + 1 }) },
  "table-side": { draw: (p, d) => table(p, d, { round: true }) },
  "bookshelf-tall": {
    draw: (p, d) => {
      const { l, r, t, b, A } = d;
      block(p, l, t, r, b - 1, A, 2);
      const shelves = 4;
      const gap = (b - t - 4) / shelves;
      for (let i = 0; i < shelves; i += 1) {
        const y0 = Math.round(t + 2 + gap * i);
        const y1 = Math.round(t + 2 + gap * (i + 1)) - 1;
        p.rect(l + 2, y0, r - l - 3, y1 - y0, "wood0");
        bookRow(p, l + 2, r - 2, y1 - 1, y1 - y0 - 1, d.seed + i * 7, 0.9);
        p.hline(l + 1, r - 1, y1, A[1]);
      }
      p.hline(l, r, b - 1, A[0]);
    },
  },
  "cabinet-record": {
    draw: (p, d) => {
      const { r, t, A, B } = d;
      cupboard(p, { ...d, t: t + 4 }, { doors: 2 });
      // the gramophone on top: a turntable, its arm, a horn in the metal
      const tx = Math.round(d.cx) - 3;
      p.hline(tx - 4, tx + 4, t + 3, "ink1");
      p.hline(tx - 3, tx + 3, t + 2, d.k ? "ink2" : "ink1");
      p.set(tx + (d.k ? 1 : -1), t + 2, "wine3");
      p.line(r - 6, t + 3, r - 3, t - 3, B[1]);
      p.ellipse(r - 2, t - 4, 2, 2, (x, y, nx) => (nx < 0 ? B[3] : B[2]));
      if (d.life.playing) {
        const ny = t - 6 - d.k * 2;
        p.set(r + 1, ny, "butter3");
        p.vline(r + 2, ny - 2, ny, "butter3");
        p.set(r - 6, ny - 3 + d.k, "butter2");
        p.vline(r - 5, ny - 5 + d.k, ny - 3 + d.k, "butter2");
      }
      void A;
    },
    frames: (life) => (life.playing ? 2 : 1),
    ms: 420,
  },
  "lamp-floor": {
    draw: (p, d) => {
      const { t, b, A, B } = d;
      const cx = Math.round(d.cx);
      const shade = Math.max(6, Math.round(d.H * 0.22));
      const top = d.life.on ? (["lamp0", "lamp1", "lamp2", "lamp2"] as const) : B;
      for (let y = 0; y < shade; y += 1) {
        const half = 3 + Math.round((y / shade) * 3);
        p.hline(cx - half, cx + half, t + y, y === shade - 1 ? top[1] : top[2]);
        p.set(cx - half, t + y, top[3]);
      }
      p.vline(cx, t + shade, b - 2, A[2]);
      p.set(cx, t + shade + 2, A[3]);
      p.hline(cx - 3, cx + 3, b - 1, A[2]);
      p.hline(cx - 4, cx + 4, b, A[1]);
    },
    light: (d) => (d.life.on ? { x: 0, y: -(d.H - 4), radius: 46, strength: 0.9 } : null),
  },
  "rug-braided": { draw: () => {}, bare: true },
  "rug-runner": { draw: () => {}, bare: true },
  "rug-sheepskin": { draw: () => {}, bare: true },
  "lamp-sconce": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const y = d.t + Math.round(d.H * 0.35);
      block(p, cx - 2, y + 5, cx + 2, y + 9, d.A);
      p.vline(cx, y + 1, y + 5, d.A[1]);
      const glass = d.life.on ? (["lamp0", "lamp1", "lamp2", "lamp2"] as const) : GLASS;
      p.ellipse(cx, y - 1, 2.5, 3, (x, yy, nx, ny) => (ny < -0.2 && nx < 0.2 ? glass[3] : glass[2]));
      p.set(cx, y + 3, d.A[3]);
    },
    light: (d) => (d.life.on ? { x: 0, y: -Math.round(d.H * 0.65), radius: 34, strength: 0.8 } : null),
  },
  "painting-meadow": {
    draw: (p, d) => {
      const { l, r, t, b, A } = d;
      const y0 = t + Math.round(d.H * 0.2);
      const y1 = b - Math.round(d.H * 0.2);
      block(p, l + 3, y0, r - 3, y1, A);
      p.rect(l + 5, y0 + 2, r - l - 9, y1 - y0 - 3, "water4");
      const hz = Math.round((y0 + y1) / 2) + 1;
      for (let x = l + 5; x < r - 4; x += 1) {
        const hill = hz + Math.round(Math.sin(x * 0.35) * 1.5);
        p.vline(x, hill, y1 - 2, x % 3 ? "grass3" : "grass4");
        if (x % 4 === 1) p.set(x, y1 - 3, x % 8 === 1 ? "rose3" : "butter2");
      }
      p.set(l + 8, y0 + 3, "cream2");
    },
  },
  "painting-still-life": {
    draw: (p, d) => {
      const { l, r, t, b, A } = d;
      const y0 = t + Math.round(d.H * 0.18);
      const y1 = b - Math.round(d.H * 0.22);
      block(p, l + 4, y0, r - 4, y1, A);
      p.rect(l + 6, y0 + 2, r - l - 11, y1 - y0 - 3, "ink2");
      const cx = Math.round(d.cx);
      p.rect(cx - 2, y1 - 7, 4, 5, "sage3");
      p.set(cx - 2, y1 - 7, "sage4");
      p.set(cx - 1, y1 - 9, "rose3");
      p.set(cx + 1, y1 - 10, "butter2");
      p.set(cx + 3, y1 - 3, "wine3");
      p.set(cx - 4, y1 - 3, "gold3");
    },
  },
  "mirror-gilt": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const ry = Math.round(d.H * 0.36);
      const rx = Math.min(Math.round(d.W * 0.32), ry - 2);
      const cy = d.t + Math.round(d.H * 0.48);
      p.ellipse(cx, cy, rx + 1, ry + 1, (x, y, nx, ny) => (ny < -0.3 || nx < -0.5 ? d.A[3] : d.A[2]));
      p.ellipse(cx, cy, rx - 1, ry - 1, (x, y, nx, ny) => (Math.abs(nx + ny * 0.6) < 0.18 ? "cream2" : ny < 0 ? "water5" : "white2"));
      p.set(cx, cy - ry - 2, d.A[3]);
    },
  },
  "clock-wall": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const cy = d.t + Math.round(d.H * 0.42);
      const rr = Math.min(Math.round(d.W * 0.3), 7);
      p.disc(cx, cy, rr + 1, d.A[2]);
      p.disc(cx, cy, rr - 1, "cream2");
      p.vline(cx, cy - rr + 2, cy, "ink1");
      p.hline(cx, cx + rr - 3, cy, "ink1");
      p.set(cx - rr + 1, cy - 1, d.A[3]);
      p.vline(cx, cy + rr + 1, cy + rr + 5, d.A[1]);
      p.disc(cx, cy + rr + 6, 1.5, "gold3");
    },
  },
  "table-farmhouse": {
    draw: (p, d) => {
      table(p, d, { runner: true });
      // the places set (house_set "places"): a cup and saucer, a plate and bread, a candle and bowl
      const slots = [d.l + Math.round(d.W * 0.2), d.r - Math.round(d.W * 0.2)];
      d.life.places.forEach((option, i) => {
        const x = slots[i % 2];
        const y = d.t;
        if (option === "tea") {
          p.hline(x - 2, x + 2, y, "white3");
          p.rect(x - 1, y - 2, 3, 2, "blue2");
          p.set(x + 2, y - 2, "blue2");
        } else if (option === "breakfast") {
          p.hline(x - 3, x + 3, y, "white3");
          p.hline(x - 1, x + 1, y - 1, "gold3");
          p.set(x + 3, y - 1, "butter2");
        } else {
          p.hline(x - 3, x + 3, y, "white3");
          p.set(x - 1, y - 1, "rose2");
          p.set(x, y - 1, "leaf3");
          p.vline(x + 4, y - 3, y - 1, "cream2");
          if (d.k) p.set(x + 4, y - 4, "flame4");
          else p.set(x + 4, y - 4, "flame3");
        }
      });
    },
    frames: (life) => (life.places.includes("supper") ? 2 : 1),
    ms: 500,
  },
  "table-bistro": { draw: (p, d) => table(p, d, { round: true }) },
  "chair-ladderback": {
    draw: (p, d) => {
      const { l, r, t, b, A, B, H } = d;
      const seat = b - Math.round(H * 0.42);
      p.vline(l + 1, t, b, A[2]);
      p.vline(r - 1, t, b, A[1]);
      p.set(l + 1, t, A[3]);
      p.set(r - 1, t, A[3]);
      for (let y = t + 2; y < seat - 1; y += 3) p.hline(l + 2, r - 2, y, A[3]);
      block(p, l, seat - 1, r, seat + 1, B);
      p.vline(r - 3, seat + 2, b, A[1]);
    },
  },
  "chair-spindle": {
    draw: (p, d) => {
      const { l, r, t, b, A, H } = d;
      const seat = b - Math.round(H * 0.42);
      p.hline(l + 1, r - 1, t, A[3]);
      p.hline(l + 1, r - 1, t + 1, A[2]);
      for (let x = l + 2; x <= r - 2; x += 2) p.vline(x, t + 2, seat - 1, A[2]);
      block(p, l, seat - 1, r, seat + 1, A);
      legs(p, [l + 1, r - 1, r - 3], seat + 2, b, A);
    },
  },
  "dresser-painted": {
    draw: (p, d) => {
      const { l, r, t, A, B, H } = d;
      const waist = t + Math.round(H * 0.55);
      // the plate rack above, open-backed
      block(p, l + 1, t, r - 1, waist, A, 2);
      const rows = 3;
      const gap = (waist - t - 3) / rows;
      for (let i = 0; i < rows; i += 1) {
        const y0 = Math.round(t + 3 + gap * i);
        const y1 = Math.round(t + 3 + gap * (i + 1)) - 1;
        p.rect(l + 3, y0, r - l - 5, y1 - y0, A[0]);
        // plates standing on the shelf, each its own round with a rim and a gap between
        const rr = Math.min(3, Math.max(1.5, (y1 - y0) / 2 - 1));
        const cy = y1 - 1 - Math.ceil(rr);
        for (let x = l + 4 + Math.ceil(rr), n = 0; x + rr < r - 3; x += Math.ceil(rr) * 2 + 2, n += 1) {
          p.disc(x, cy, rr, n % 2 ? B[2] : B[3]);
          p.set(x, cy, B[1]);
          if (rr > 2) p.set(x - 1, cy - Math.ceil(rr) + 1, "blue2");
        }
        p.hline(l + 2, r - 2, y1, A[3]);
      }
      cupboard(p, { ...d, t: waist + 1 }, { doors: 2, top: A });
    },
  },
  "cabinet-kitchen": { draw: (p, d) => cupboard(p, { ...d, t: d.t + 1 }, { doors: 2, top: d.B }) },
  "trolley-herbs": {
    draw: (p, d) => {
      const { l, r, t, b, A, B } = d;
      for (const y of [t + Math.round(d.H * 0.35), b - 3]) {
        p.hline(l, r, y, A[2]);
        p.hline(l, r, y + 1, A[1]);
      }
      p.vline(l, t + 3, b, A[2]);
      p.vline(r, t + 3, b, A[1]);
      for (const [i, x] of [l + 3, d.cx, r - 3].entries()) {
        const y = t + Math.round(d.H * 0.35);
        pot(p, Math.round(x), y - 1, 2, 3, B);
        p.ellipse(Math.round(x), y - 6, 2.5, 2.5, (xx, yy) => (bayer(xx, yy) < 0.5 ? "leaf3" : i === 1 ? "sage3" : "leaf4"));
      }
      p.set(l + 1, b + 0, "ink1");
      p.set(r - 1, b + 0, "ink1");
    },
  },
  "bed-brass": { draw: (p, d) => bed(p, d, false) },
  "bed-carved": { draw: (p, d) => bed(p, d, true) },
  "bedside-table": { draw: (p, d) => cupboard(p, d, { drawers: 1, top: d.A, plinth: false }) },
  "dresser-chest": { draw: (p, d) => cupboard(p, d, { drawers: 3 }) },
  "wardrobe-painted": { draw: (p, d) => cupboard(p, d, { doors: 2, arch: true }) },
  "chest-blanket": {
    draw: (p, d) => {
      const { l, r, t, b, A, B } = d;
      block(p, l, t + 3, r, b - 1, A, 2);
      p.hline(l + 1, r - 1, t + 5, A[1]);
      p.set(Math.round(d.cx), t + 7, "gold3");
      // a folded blanket on the lid
      pad(p, l + 3, t, r - 6, t + 4, B);
      p.hline(l + 4, r - 7, t + 2, B[3]);
      p.hline(l, r, b - 1, A[0]);
    },
  },
  "curtains-linen": { draw: () => {}, bare: true },
  "curtains-velvet": { draw: () => {}, bare: true },
  "vase-ceramic": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const h = Math.min(8, Math.round(d.H * 0.45));
      for (let y = 0; y < h; y += 1) {
        const half = y < 2 ? 1 : y < h - 1 ? 2 + (y > h / 2 ? 1 : 0) : 2;
        p.hline(cx - half, cx + half, d.b - h + 1 + y, d.A[2]);
        p.set(cx - half, d.b - h + 1 + y, d.A[3]);
        p.set(cx + half, d.b - h + 1 + y, d.A[1]);
      }
      stems(p, cx, d.b - h, d.H - h, d.life.flowers, 3);
    },
  },
  "vase-bud": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      p.vline(cx, d.b - 5, d.b, d.A[2]);
      p.hline(cx - 1, cx + 1, d.b - 1, d.A[2]);
      p.hline(cx - 1, cx + 1, d.b - 2, d.A[3]);
      stems(p, cx, d.b - 5, d.H - 5, d.life.flowers, 1);
    },
  },
  candles: {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      p.hline(cx - 4, cx + 4, d.b, d.A[1]);
      p.hline(cx - 3, cx + 3, d.b - 1, d.A[2]);
      [[-3, 7], [0, 9], [3, 6]].forEach(([dx, h]) => {
        p.vline(cx + dx, d.b - 1 - h, d.b - 2, "cream2");
        p.set(cx + dx, d.b - 1 - h, "cream1");
        if (d.life.on) flame(p, cx + dx, d.b - 2 - h, (d.k + dx) & 1);
      });
    },
    frames: (life) => (life.on ? 2 : 1),
    ms: 300,
    light: (d) => (d.life.on ? { x: 0, y: -10, radius: 26, strength: 0.75 } : null),
  },
  "books-stack": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const tones: Ramp[] = [d.A, ["blue0", "blue1", "blue2", "blue3"], ["sage1", "sage2", "sage3", "sage4"]];
      tones.forEach((R, i) => {
        const y = d.b - i * 2;
        const off = i === 1 ? 1 : 0;
        p.hline(cx - 5 + off, cx + 4 + off, y, R[1]);
        p.hline(cx - 5 + off, cx + 4 + off, y - 1, R[2]);
        p.set(cx + 4 + off, y - 1, "cream2");
      });
    },
  },
  "clock-mantel": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      for (let x = cx - 4; x <= cx + 4; x += 1) {
        const u = (x - cx) / 4;
        p.vline(x, Math.round(d.b - 9 + u * u * 3), d.b, x === cx - 4 ? d.A[3] : d.A[2]);
      }
      p.disc(cx, d.b - 5, 2, "cream2");
      p.set(cx, d.b - 6, "ink1");
      p.set(cx + 1, d.b - 5, "ink1");
      p.hline(cx - 5, cx + 5, d.b, d.A[1]);
    },
  },
  "lamp-table": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const shade = d.life.on ? (["lamp0", "lamp1", "lamp2", "lamp2"] as const) : d.B;
      for (let y = 0; y < 5; y += 1) {
        const half = 2 + Math.round(y * 0.7);
        p.hline(cx - half, cx + half, d.b - 15 + y, y === 4 ? shade[1] : shade[2]);
        p.set(cx - half, d.b - 15 + y, shade[3]);
      }
      p.vline(cx, d.b - 10, d.b - 6, "gold2");
      p.ellipse(cx, d.b - 3, 3, 3, (x, y, nx, ny) => (nx < -0.2 && ny < 0 ? d.A[3] : nx > 0.4 ? d.A[1] : d.A[2]));
    },
    light: (d) => (d.life.on ? { x: 0, y: -13, radius: 30, strength: 0.8 } : null),
  },
  teapot: {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      p.ellipse(cx, d.b - 3, 4, 3, (x, y, nx, ny) => (nx < -0.2 && ny < -0.1 ? d.A[3] : nx > 0.4 || ny > 0.6 ? d.A[1] : d.A[2]));
      p.set(cx, d.b - 7, d.A[3]);
      p.line(cx + 4, d.b - 3, cx + 6, d.b - 6, d.A[2]);
      p.vline(cx - 5, d.b - 5, d.b - 2, d.A[1]);
      if (d.life.tea) steam(p, cx + 6, d.b - 8, d.k);
    },
    frames: (life) => (life.tea ? 3 : 1),
    ms: 380,
  },
  "bowl-fruit": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      p.set(cx - 2, d.b - 4, "wine3");
      p.set(cx - 1, d.b - 4, "wine4");
      p.set(cx + 1, d.b - 4, "gold3");
      p.set(cx + 2, d.b - 4, "leaf3");
      p.set(cx, d.b - 5, "brick3");
      p.hline(cx - 4, cx + 4, d.b - 3, d.A[3]);
      p.hline(cx - 3, cx + 3, d.b - 2, d.A[2]);
      p.hline(cx - 2, cx + 2, d.b - 1, d.A[1]);
      p.hline(cx - 1, cx + 1, d.b, d.A[1]);
    },
  },
  "table-setting": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      p.hline(cx - 4, cx + 2, d.b, d.A[2]);
      p.hline(cx - 3, cx + 1, d.b - 1, d.A[3]);
      p.vline(cx + 4, d.b - 3, d.b, "stone3");
      p.vline(cx - 6, d.b - 3, d.b, "stone3");
    },
  },
  kettle: {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      p.ellipse(cx, d.b - 3, 4, 3, (x, y, nx, ny) => (nx < -0.2 && ny < -0.1 ? d.A[3] : nx > 0.4 ? d.A[1] : d.A[2]));
      p.hline(cx - 2, cx + 2, d.b - 7, "ink2");
      p.set(cx - 3, d.b - 6, "ink2");
      p.set(cx + 3, d.b - 6, "ink2");
      p.line(cx + 4, d.b - 3, cx + 6, d.b - 5, d.A[1]);
    },
  },
  canisters: {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      [[-4, 9], [0, 7], [4, 5]].forEach(([dx, h]) => {
        block(p, cx + dx - 1, d.b - h + 1, cx + dx + 1, d.b, d.A);
        p.set(cx + dx, d.b - h, "wood3");
        p.set(cx + dx, d.b - Math.round(h / 2), "blue2");
      });
    },
  },
  "plant-trailing": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      pot(p, cx, d.b, 3, 4, d.A);
      p.ellipse(cx, d.b - 5, 4, 2.5, (x, y) => (bayer(x, y) < 0.5 ? "leaf3" : "leaf4"));
      for (const [dx, len] of [[-4, 6], [4, 8], [-2, 4]]) {
        for (let i = 0; i < len; i += 1) p.set(cx + dx + (i % 3 === 2 ? Math.sign(dx) : 0), d.b - 4 + i, i % 2 ? "leaf3" : "leaf2");
      }
    },
  },
  "plant-fern": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const ph = Math.max(5, Math.round(d.H * 0.3));
      pot(p, cx, d.b, Math.max(3, Math.round(d.W * 0.2)), ph, d.A);
      fronds(p, cx, d.b - ph, d.H - ph, Math.round(d.W * 0.45), d.seed);
    },
  },
  "plant-olive": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const ph = Math.max(5, Math.round(d.H * 0.18));
      pot(p, cx, d.b, Math.max(3, Math.round(d.W * 0.2)), ph, d.A);
      p.vline(cx, d.b - ph - Math.round(d.H * 0.4), d.b - ph, "bark3");
      p.set(cx + 1, d.b - ph - 4, "bark2");
      p.clump(cx, d.t + Math.round(d.H * 0.28), Math.round(d.W * 0.42), Math.round(d.H * 0.28), ["sage1", "sage2", "sage3", "sage4"], d.seed);
      p.set(cx - 2, d.t + Math.round(d.H * 0.3), "ink2");
      p.set(cx + 3, d.t + Math.round(d.H * 0.4), "ink2");
    },
  },
  "wreath-winter": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const cy = d.t + Math.round(d.H * 0.45);
      const rr = Math.min(Math.round(d.W * 0.32), 8);
      for (let a = 0; a < 40; a += 1) {
        const t = (a / 40) * Math.PI * 2;
        const x = Math.round(cx + Math.cos(t) * rr);
        const y = Math.round(cy + Math.sin(t) * rr);
        p.disc(x, y, 1.5, a % 3 ? "leaf2" : "leaf3");
      }
      for (let a = 0; a < 7; a += 1) {
        const t = (a / 7) * Math.PI * 2 + 0.4;
        p.set(Math.round(cx + Math.cos(t) * rr), Math.round(cy + Math.sin(t) * rr), "wine3");
      }
      p.hline(cx - 2, cx + 2, cy + rr + 1, "wine3");
      p.set(cx - 2, cy + rr + 2, "wine2");
      p.set(cx + 2, cy + rr + 2, "wine2");
    },
  },
  "garland-summer": {
    draw: (p, d) => {
      const y0 = d.t + Math.round(d.H * 0.3);
      for (let x = d.l + 2; x <= d.r - 2; x += 1) {
        const u = (x - d.cx) / (d.W / 2);
        const y = Math.round(y0 + (1 - u * u) * 5);
        p.set(x, y, "leaf2");
        if (x % 5 === 0) {
          p.set(x, y + 1, d.A[2]);
          p.set(x - 1, y + 1, d.A[1]);
          p.set(x + 1, y + 1, d.A[3]);
          p.set(x, y + 2, d.A[2]);
        } else if (x % 5 === 2) p.set(x, y + 1, "leaf3");
      }
    },
  },
  "lantern-star": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const glass = d.life.on ? "lamp2" : "white2";
      p.vline(cx, d.b - 12, d.b - 10, d.A[1]);
      const star: [number, number][] = [[0, -8], [-1, -7], [0, -7], [1, -7], [-3, -6], [-2, -6], [-1, -6], [0, -6], [1, -6], [2, -6], [3, -6], [-2, -5], [-1, -5], [0, -5], [1, -5], [2, -5], [-1, -4], [0, -4], [1, -4], [-2, -3], [-1, -3], [1, -3], [2, -3], [-2, -2], [2, -2]];
      for (const [dx, dy] of star) p.set(cx + dx, d.b + dy + 1, dy === -6 && Math.abs(dx) === 3 ? d.A[2] : glass);
      p.set(cx, d.b - 5, d.life.on ? "flame4" : "gold3");
      p.hline(cx - 2, cx + 2, d.b, d.A[1]);
    },
    light: (d) => (d.life.on ? { x: 0, y: -6, radius: 24, strength: 0.7 } : null),
  },
  "frame-butterfly": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const cy = d.t + Math.round(d.H * 0.45);
      const s = Math.min(Math.round(d.W * 0.3), 7);
      block(p, cx - s, cy - s, cx + s, cy + s, d.A);
      p.rect(cx - s + 2, cy - s + 2, 2 * s - 3, 2 * s - 3, "cream2");
      p.set(cx, cy, "ink1");
      p.set(cx, cy + 1, "ink1");
      for (const [dx, dy, c] of [[-1, -1, "blue3"], [-2, -1, "blue2"], [-2, 0, "blue2"], [-1, 1, "blue3"], [1, -1, "blue3"], [2, -1, "blue2"], [2, 0, "blue2"], [1, 1, "blue3"]] as const) p.set(cx + dx, cy + dy, c);
    },
  },
  "jar-fireflies": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      for (let y = d.b - 7; y <= d.b; y += 1) {
        p.hline(cx - 3, cx + 3, y, y === d.b ? "white1" : "water5");
        p.set(cx - 3, y, "white2");
        p.set(cx + 3, y, "white1");
      }
      p.hline(cx - 2, cx + 2, d.b - 8, "wood2");
      p.hline(cx - 2, cx + 2, d.b - 9, "wood3");
      const spots: [number, number][][] = [[[-1, -5], [1, -2], [2, -6]], [[0, -4], [-2, -2], [1, -6]], [[1, -5], [-1, -3], [-2, -6]]];
      for (const [dx, dy] of spots[d.k % 3]) p.set(cx + dx, d.b + dy, "firefly1");
    },
    frames: () => 3,
    ms: 520,
    light: () => ({ x: 0, y: -4, radius: 16, strength: 0.6, kind: "fey" }),
  },
  "music-box": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      block(p, cx - 5, d.b - 4, cx + 4, d.b, d.A);
      p.hline(cx - 5, cx + 4, d.b - 5, d.A[3]);
      p.set(cx, d.b - 2, "gold3");
      if (d.life.playing) {
        // the lid up, a little dancer turning
        p.line(cx - 5, d.b - 5, cx - 7, d.b - 10, d.A[2]);
        p.vline(cx + 1, d.b - 8, d.b - 6, d.k ? "rose3" : "rose4");
        p.set(cx + (d.k ? 2 : 0), d.b - 7, "rose3");
        p.set(cx + 4, d.b - 10 - d.k, "butter3");
      }
    },
    frames: (life) => (life.playing ? 2 : 1),
    ms: 400,
  },
  "jug-stoneware": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const h = Math.min(9, Math.round(d.H * 0.45));
      for (let y = 0; y < h; y += 1) {
        const half = y < 1 ? 2 : y < 3 ? 2 : 3;
        p.hline(cx - half, cx + half, d.b - h + 1 + y, d.A[2]);
        p.set(cx - half, d.b - h + 1 + y, d.A[3]);
        p.set(cx + half, d.b - h + 1 + y, d.A[1]);
      }
      p.hline(cx - 3, cx + 3, d.b - Math.round(h / 2), "cream1");
      p.vline(cx + 4, d.b - h + 2, d.b - h + 5, d.A[1]);
      stems(p, cx, d.b - h, d.H - h, d.life.flowers, 3);
    },
  },
  "vase-crystal": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      const h = Math.min(10, Math.round(d.H * 0.4));
      for (let y = 0; y < h; y += 1) {
        const half = 2 + Math.round((y / h) * 1.5);
        p.hline(cx - half, cx + half, d.b - h + 1 + y, (cx + y) % 3 ? "water5" : "white2");
        p.set(cx - half, d.b - h + 1 + y, "white3");
        p.set(cx + half, d.b - h + 1 + y, "white1");
      }
      stems(p, cx, d.b - h, d.H - h, d.life.flowers, 4);
    },
  },
  "bowl-floating": {
    draw: (p, d) => {
      const cx = Math.round(d.cx);
      p.hline(cx - 5, cx + 5, d.b - 3, "water4");
      p.hline(cx - 5, cx + 5, d.b - 2, d.A[3]);
      p.hline(cx - 4, cx + 4, d.b - 1, d.A[2]);
      p.hline(cx - 3, cx + 3, d.b, d.A[1]);
      d.life.flowers.forEach((s, i) => {
        const x = cx - 3 + i * 3;
        const c = PETALS[s];
        p.hline(x - 1, x + 1, d.b - 4, c.mid);
        p.set(x, d.b - 5, c.light);
      });
    },
  },
  "board-notes": {
    draw: (p, d) => {
      const s = Math.min(Math.round(d.W * 0.36), 9);
      const cx = Math.round(d.cx);
      const cy = d.t + Math.round(d.H * 0.45);
      block(p, cx - s, cy - s + 1, cx + s, cy + s - 1, d.A);
      for (let y = cy - s + 2; y <= cy + s - 3; y += 1) for (let x = cx - s + 2; x <= cx + s - 2; x += 1) p.set(x, y, bayer(x, y) < 0.4 ? "gold2" : "gold3");
      const notes: [number, number, ColorName][] = [[-5, -5, "cream2"], [1, -4, "rose4"], [-3, 1, "butter3"]];
      for (const [dx, dy, c] of notes) {
        p.rect(cx + dx, cy + dy, 4, 4, c);
        p.hline(cx + dx + 1, cx + dx + 2, cy + dy + 2, "stone2");
        p.set(cx + dx + 1, cy + dy, "wine3");
      }
      if (d.life.note) {
        p.rect(cx + 2, cy + 1, 4, 4, "cream2");
        p.hline(cx + 3, cx + 4, cy + 3, "ink2");
        p.set(cx + 3, cy + 1, "blue2");
      }
    },
  },
  "shelf-wall": {
    draw: (p, d) => {
      const y = d.b - Math.round(d.H * 0.28);
      block(p, d.l + 2, y, d.r - 2, y + 1, d.A);
      for (const x of [d.l + 6, d.r - 6]) {
        p.vline(x, y + 2, y + 5, d.A[1]);
        p.set(x - 1, y + 2, d.A[1]);
      }
    },
  },
  "plate-rack": {
    draw: (p, d) => {
      const { l, r, t, b, A, B } = d;
      const y0 = t + Math.round(d.H * 0.1);
      const y1 = b - Math.round(d.H * 0.1);
      for (const x of [l + 3, r - 3]) p.vline(x, y0, y1, A[2]);
      for (let i = 0; i < 2; i += 1) {
        const y = Math.round(y0 + ((y1 - y0) * (i + 1)) / 2);
        p.hline(l + 3, r - 3, y, A[2]);
        p.hline(l + 3, r - 3, y - 1, A[3]);
        const rr = Math.min(4, Math.max(2, Math.round((y1 - y0) / 7)));
        for (let x = l + 7; x < r - 5; x += rr * 2 + 2) {
          p.disc(x, y - rr - 1, rr, (x / 3) % 2 ? B[2] : B[3]);
          p.set(x, y - rr - 1, B[1]);
          if (rr > 2) p.set(x - 1, y - rr - 2, "blue2");
        }
      }
    },
  },
  "rail-copper": {
    draw: (p, d) => {
      const y = d.t + Math.round(d.H * 0.25);
      p.hline(d.l + 3, d.r - 3, y, d.A[3]);
      p.hline(d.l + 3, d.r - 3, y + 1, d.A[1]);
      const xs = [d.l + 8, Math.round(d.cx), d.r - 9];
      xs.forEach((x, i) => {
        p.vline(x, y + 1, y + 3 + i, "ink2");
        if (i === 1) {
          p.ellipse(x, y + 9, 4, 3, (xx, yy, nx, ny) => (nx < -0.2 && ny < 0 ? d.A[3] : d.A[2]));
          p.vline(x, y + 4, y + 6, d.A[1]);
        } else {
          p.vline(x, y + 4, y + 9, "stone3");
          p.disc(x, y + 11, 1.5, i ? "wood3" : "stone4");
        }
      });
    },
  },
};

/* --------------------------------------------------------- size and draw */

/** How a piece is drawn: its box in art pixels, and the room's scale where it stands. */
export type PieceSize = { W: number; H: number };

/** Draws a piece about its foot: still art, frames when it moves, and its light. */
export function pieceArt(
  type: FurnishingId,
  size: PieceSize,
  ramps: { A: Ramp; B: Ramp },
  life: PieceLife,
  opts: { seed?: number; ghost?: boolean } = {},
): { art: Art; frames: Art[] | null; ms: number; light: Light | null } {
  const form = FORMS[type];
  const W = Math.max(3, size.W);
  const H = Math.max(3, size.H);
  const n = form.frames?.(life) ?? 1;
  const pad = 14;
  const make = (k: number) =>
    generated(W + pad * 2, H + pad * 2, { x: pad + Math.floor(W / 2), y: pad + H }, (p, fx, fy) => {
      const l = fx - Math.floor(W / 2);
      const d: Draw = { l, r: l + W - 1, t: fy - H, b: fy, cx: l + (W - 1) / 2, W, H, A: ramps.A, B: ramps.B, life, k, seed: opts.seed ?? 1 };
      form.draw(p, d);
      if (!form.bare && H >= 6) outline(p);
      if (opts.ghost) for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) if ((x + y) % 2) p.set(x, y, 0);
    });
  const arts = Array.from({ length: n }, (_, k) => make(k));
  const still = arts[0];
  const l = -Math.floor(W / 2);
  const d: Draw = { l, r: l + W - 1, t: -H, b: 0, cx: l + (W - 1) / 2, W, H, A: ramps.A, B: ramps.B, life, k: 0, seed: opts.seed ?? 1 };
  return { art: still, frames: n > 1 ? arts : null, ms: form.ms ?? 400, light: form.light?.(d) ?? null };
}

/** Whether a piece draws itself (floor, wall, surface) rather than the room drawing it (rugs, curtains). */
export const drawsItself = (type: FurnishingId) => !FORMS[type].bare;

/* ------------------------------------------------------- rugs and curtains */

/** A rug on the floor's own cells: `at(u, v)` gives a floor pixel for a point of the rug (0…1 each way). */
export function paintRug(p: Pix, type: FurnishingId, ramps: { A: Ramp; B: Ramp }, quad: { x: number; y: number }[]) {
  const [p0, p1, p2, p3] = quad; // back-left, back-right, front-right, front-left
  const y0 = Math.round(Math.min(p0.y, p1.y));
  const y1 = Math.round(Math.max(p2.y, p3.y));
  const { A, B } = ramps;
  for (let y = y0; y <= y1; y += 1) {
    const v = (y - y0) / Math.max(1, y1 - y0);
    const xl = p0.x + (p3.x - p0.x) * v;
    const xr = p1.x + (p2.x - p1.x) * v;
    for (let x = Math.round(xl); x <= Math.round(xr); x += 1) {
      const u = (x - xl) / Math.max(1, xr - xl);
      const du = Math.abs(u - 0.5) * 2;
      const dv = Math.abs(v - 0.5) * 2;
      let c: ColorName | null = null;
      if (type === "rug-braided") {
        const rr = Math.hypot(du, dv);
        if (rr > 1) continue;
        const ring = Math.floor(rr * 5);
        c = ring % 2 ? B[2] : ring === 4 ? A[1] : A[2];
        if (bayer(x, y) < 0.2) c = ring % 2 ? B[3] : A[3];
      } else if (type === "rug-runner") {
        if (du > 0.98) {
          if (x % 2) c = "cream1";
          else continue;
        } else {
          const band = dv > 0.7 ? A[1] : dv > 0.45 ? B[2] : dv > 0.2 ? A[2] : B[3];
          c = bayer(x, y) < 0.15 ? A[3] : band;
        }
      } else {
        // sheepskin: a soft, uneven edge
        const edge = 1 - 0.18 * Math.sin(u * 17 + v * 5) - 0.1 * bayer(x, y);
        if (Math.hypot(du * 0.9, dv) > edge) continue;
        c = bayer(x, y) < 0.35 ? A[3] : A[2];
        if (dv > 0.75) c = A[1];
      }
      p.set(x, y, c);
    }
  }
}

/** Curtains at a window (its frame in art pixels): two panels and their rod. */
export function paintCurtains(p: Pix, type: FurnishingId, ramps: { A: Ramp; B: Ramp }, frame: { x0: number; y0: number; x1: number; y1: number }, open: boolean) {
  const { A, B } = ramps;
  const velvet = type === "curtains-velvet";
  const rod = velvet ? B : (["wood1", "wood2", "wood3", "wood4"] as const);
  const top = frame.y0 - 4;
  const bottom = velvet ? frame.y1 + 6 : frame.y1 + 2;
  p.hline(frame.x0 - 8, frame.x1 + 8, top, rod[2]);
  p.hline(frame.x0 - 8, frame.x1 + 8, top + 1, rod[1]);
  p.set(frame.x0 - 9, top, rod[3]);
  p.set(frame.x1 + 9, top, rod[3]);
  const width = Math.round((frame.x1 - frame.x0) * (open ? 0.16 : 0.24)) + (velvet ? 2 : 0);
  for (const side of [-1, 1] as const) {
    for (let y = top + 2; y <= bottom; y += 1) {
      // gathered at a tie-back two thirds down
      const tie = velvet ? Math.abs(y - (frame.y0 + (frame.y1 - frame.y0) * 0.62)) < 1.5 : false;
      const narrow = velvet ? Math.max(0, 3 - Math.abs(y - (frame.y0 + (frame.y1 - frame.y0) * 0.62)) / 4) : 0;
      const w = Math.round(width - narrow);
      const outer = side < 0 ? frame.x0 - 7 : frame.x1 + 7;
      for (let i = 0; i <= w; i += 1) {
        const x = outer - side * i;
        const fold = (i + (velvet ? 0 : y >> 3)) % 3;
        p.set(x, y, tie ? B[3] : fold === 0 ? A[1] : fold === 1 ? A[2] : A[3]);
      }
    }
  }
}

/* ------------------------------------------------------------- portraits */

/** A piece, small and on its own, for the tray and the panels: in day colours, framed with a pixel to spare. */
export function piecePortrait(
  type: FurnishingId,
  layer: string,
  w: number,
  d: number,
  ramps: { A: Ramp; B: Ramp },
  life: PieceLife,
  /** The piece as it stands at the back wall (standingSize at scale 1). */
  standing?: PieceSize,
): Pix {
  if (layer === "rug") {
    const W = 12 + w * 6;
    const H = 6 + d * 4;
    const p = new Pix(W + 2, H + 2);
    paintRug(p, type, ramps, [{ x: 4, y: 1 }, { x: W - 3, y: 1 }, { x: W, y: H }, { x: 1, y: H }]);
    return p;
  }
  if (layer === "window") {
    const p = new Pix(34, 30);
    p.rect(11, 6, 12, 18, "glass1");
    p.hline(11, 22, 15, "white3");
    p.vline(16, 6, 23, "white3");
    paintCurtains(p, type, ramps, { x0: 11, y0: 6, x1: 22, y1: 23 }, false);
    return p;
  }
  const base = standing ?? (layer === "wall" ? { W: 27 * w, H: 37 * d } : { W: 25 * w, H: 25 });
  // Big pieces shrink to fit a portrait; small ones keep their size (and scale up crisply).
  const k = Math.min(1, PORTRAIT_MAX / Math.max(base.W, base.H));
  const size = { W: Math.max(4, Math.round(base.W * k)), H: Math.max(4, Math.round(base.H * k)) };
  const { art } = pieceArt(type, size, ramps, life);
  const out = new Pix(art.pix.w + 2, art.pix.h + 2);
  out.blit(art.pix, 1, 1);
  return out;
}

/** The largest side of a portrait, in art pixels. */
const PORTRAIT_MAX = 38;

/** How big a piece stands at the back wall, in art pixels (scene/house.ts FURNISHING_HEIGHT ÷ 4). */
export function standingSize(type: FurnishingId, layer: string, w: number, d: number, heightUnits: number | undefined, scale: number, cellWidth: number, wallRow: number): PieceSize {
  if (layer === "wall") return { W: Math.round((w * cellWidth) / 4), H: Math.round((d * wallRow) / 4) };
  if (layer === "surface") return { W: SURFACE_W[type] ?? 9, H: Math.max(4, Math.round(((heightUnits ?? 40) * scale) / 4)) };
  return { W: Math.round((w * cellWidth * 0.92 * scale) / 4), H: Math.round(((heightUnits ?? 100) * scale) / 4) };
}

/** Small things' widths (art px). */
const SURFACE_W: Partial<Record<FurnishingId, number>> = {
  "vase-ceramic": 9,
  "vase-bud": 5,
  candles: 9,
  "books-stack": 11,
  "clock-mantel": 11,
  "lamp-table": 10,
  teapot: 12,
  "bowl-fruit": 11,
  "table-setting": 14,
  kettle: 12,
  canisters: 13,
  "plant-trailing": 11,
  "lantern-star": 9,
  "jar-fireflies": 9,
  "music-box": 12,
  "jug-stoneware": 11,
  "vase-crystal": 11,
  "bowl-floating": 13,
};
