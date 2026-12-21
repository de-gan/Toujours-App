/**
 * PROTOTYPE B: the living room in pixel art (design review only).
 *
 * The room is the living room's real grid (world_rooms.grid): 12 floor
 * columns × 3 rows, 12 wall columns × 2 rows, with the door, the hearth and
 * the window where its blocked cells are. One floor cell is 32 × 32 art
 * pixels (two 16 px tiles), one wall cell 32 × 48.
 *
 * Furnishings are drawn as separate sprites, recoloured by palette swap
 * for their material swatches, and composited into the one indexed
 * picture whenever the arrangement changes, so the fire's and the lamp's
 * light falls on them like on everything else.
 */
import type { RoomGrid } from "@/features/world/catalog";
import { idx, rampLength, type ColorName } from "@/features/world/pixel/palette";
import { Pix, bayer, recolour, rng, spriteSize, type Mote, type Overlay, type Sprite } from "@/features/world/pixel/pix";
import { stateFrame } from "@/features/world/pixel/asset";
import type { AssetBook } from "@/features/world/pixel/registry";
import type { StageScene as Scene } from "@/features/world/pixel/stage";

export const RW = 400;
export const RH = 225;
export const ROOM_X = 8;
export const CELL = 32;
export const FLOOR_Y = 129;
export const WALL_Y = 33;
export const WALL_ROW = 48;

/** The living room's grid, as world_rooms.grid holds it. */
export const LIVING_GRID: RoomGrid = {
  floor: { cols: 12, rows: 3 },
  wall: { cols: 12, rows: 2 },
  project: "living-armchair",
  window: true,
  blocked: {
    floor: [[0, 0], [1, 0], [4, 0], [5, 0], [6, 0]],
    wall: [[0, 1], [1, 1], [4, 0], [5, 0], [6, 0], [4, 1], [5, 1], [6, 1], [7, 0], [8, 0], [9, 0], [10, 0], [8, 1], [9, 1], [10, 1]],
  },
  until: [],
  shelves: { mantel: { spots: 3, project: "living-hearth-1" }, sill: { spots: 1, project: "living-window" } },
};

/* --------------------------------------------------------------- swatches */

/** Fabric and wood swatches (SWATCH_IDS) as four-tone ramps, dark to light. */
export const FABRICS = {
  rose: ["rose0", "rose1", "rose2", "rose3"],
  moss: ["sage0", "sage1", "sage2", "sage3"],
  cornflower: ["blue0", "blue1", "blue2", "blue3"],
  mustard: ["gold1", "gold2", "gold3", "gold4"],
  plum: ["lilac0", "lilac1", "lilac2", "lilac3"],
  midnight: ["slate0", "slate1", "slate2", "slate3"],
  oat: ["plaster0", "plaster1", "plaster2", "plaster3"],
} as const satisfies Record<string, readonly ColorName[]>;
export type Fabric = keyof typeof FABRICS;
export const WOODS = {
  oak: ["wood1", "wood2", "wood3", "wood4"],
  walnut: ["wood0", "wood1", "wood2", "wood3"],
  "honey-pine": ["wood2", "wood3", "wood4", "wood5"],
} as const satisfies Record<string, readonly ColorName[]>;
export type Wood = keyof typeof WOODS;

/* ---------------------------------------------------------------- pieces */

export type PieceKind = "sofa-chesterfield" | "armchair-wingback" | "table-coffee" | "lamp-floor" | "bookshelf-tall" | "plant-fern" | "rug-braided" | "painting-meadow" | "clock-wall";

/** The catalog's facts for each piece (world_furnishing_types). */
export const PIECE_TYPES: Record<PieceKind, { layer: "floor" | "rug" | "wall"; w: number; d: number; tall: boolean; againstWall: boolean; flippable: boolean; glow: boolean; fabric: boolean }> = {
  "sofa-chesterfield": { layer: "floor", w: 3, d: 1, tall: false, againstWall: false, flippable: false, glow: false, fabric: true },
  "armchair-wingback": { layer: "floor", w: 2, d: 1, tall: false, againstWall: false, flippable: true, glow: false, fabric: true },
  "table-coffee": { layer: "floor", w: 2, d: 1, tall: false, againstWall: false, flippable: false, glow: false, fabric: false },
  "lamp-floor": { layer: "floor", w: 1, d: 1, tall: false, againstWall: false, flippable: false, glow: true, fabric: true },
  "bookshelf-tall": { layer: "floor", w: 2, d: 1, tall: true, againstWall: true, flippable: false, glow: false, fabric: false },
  "plant-fern": { layer: "floor", w: 1, d: 1, tall: false, againstWall: false, flippable: false, glow: false, fabric: false },
  "rug-braided": { layer: "rug", w: 3, d: 2, tall: false, againstWall: false, flippable: false, glow: false, fabric: true },
  "painting-meadow": { layer: "wall", w: 2, d: 1, tall: false, againstWall: false, flippable: false, glow: false, fabric: false },
  "clock-wall": { layer: "wall", w: 1, d: 1, tall: false, againstWall: false, flippable: false, glow: false, fabric: false },
};

export type Placed = { id: string; kind: PieceKind; col: number; row: number; flipped: boolean; fabric: Fabric; wood: Wood; on: boolean };

export const START: Placed[] = [
  { id: "p-rug", kind: "rug-braided", col: 4, row: 1, flipped: false, fabric: "rose", wood: "oak", on: false },
  { id: "p-shelf", kind: "bookshelf-tall", col: 2, row: 0, flipped: false, fabric: "oat", wood: "walnut", on: false },
  { id: "p-sofa", kind: "sofa-chesterfield", col: 8, row: 0, flipped: false, fabric: "moss", wood: "walnut", on: false },
  { id: "p-chair", kind: "armchair-wingback", col: 2, row: 1, flipped: false, fabric: "rose", wood: "oak", on: false },
  { id: "p-table", kind: "table-coffee", col: 5, row: 2, flipped: false, fabric: "oat", wood: "oak", on: false },
  { id: "p-lamp", kind: "lamp-floor", col: 11, row: 0, flipped: false, fabric: "oat", wood: "oak", on: true },
  { id: "p-fern", kind: "plant-fern", col: 7, row: 0, flipped: false, fabric: "oat", wood: "oak", on: false },
  { id: "p-painting", kind: "painting-meadow", col: 2, row: 0, flipped: false, fabric: "oat", wood: "oak", on: false },
  { id: "p-clock", kind: "clock-wall", col: 11, row: 0, flipped: false, fabric: "oat", wood: "walnut", on: false },
];

/** Where a piece is drawn and tapped, in art pixels. */
export function pieceBox(p: Placed, book: AssetBook): { x: number; y: number; w: number; h: number; z: number } {
  const t = PIECE_TYPES[p.kind];
  const x = ROOM_X + p.col * CELL;
  const w = t.w * CELL;
  if (t.layer === "wall") return { x, y: WALL_Y + p.row * WALL_ROW, w, h: t.d * WALL_ROW, z: 5 };
  if (t.layer === "rug") return { x, y: FLOOR_Y + p.row * CELL, w, h: t.d * CELL, z: 1 };
  const art = drawPiece(p, book);
  const base = FLOOR_Y + (p.row + t.d) * CELL - 5;
  return { x: x + Math.round((w - art.w) / 2), y: base - art.h, w: art.w, h: art.h, z: 10 + p.row * 10 + p.col / 20 };
}

const cache = new Map<string, Pix>();

/** A piece's sprite (cached by everything that changes its look). */
export function drawPiece(p: Placed, book: AssetBook): Pix {
  const key = `${book.has("furniture")}:${p.kind}:${p.fabric}:${p.wood}:${p.flipped}:${p.on}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const f = FABRICS[p.fabric] as readonly ColorName[];
  const w = WOODS[p.wood] as readonly ColorName[];
  let out: Pix;
  switch (p.kind) {
    case "sofa-chesterfield": out = sofa(f, w); break;
    case "armchair-wingback": {
      const a = book.get("furniture", "armchair-wingback");
      out = a ? authored(stateFrame(a), f, w) : armchair(f, w);
      break;
    }
    case "table-coffee": out = coffeeTable(w); break;
    case "lamp-floor": {
      const a = book.get("furniture", "lamp-floor");
      out = a ? authored(stateFrame(a, p.on ? "on" : "off"), f, w) : floorLamp(f, p.on);
      break;
    }
    case "bookshelf-tall": out = bookshelf(w); break;
    case "plant-fern": out = fern(); break;
    case "rug-braided": out = rug(f); break;
    case "painting-meadow": out = painting(w); break;
    case "clock-wall": out = clock(w); break;
  }
  if (p.flipped) out = mirror(out);
  cache.set(key, out);
  return out;
}

function mirror(src: Pix): Pix {
  const out = new Pix(src.w, src.h);
  for (let y = 0; y < src.h; y += 1) for (let x = 0; x < src.w; x += 1) out.c[y * src.w + (src.w - 1 - x)] = src.c[y * src.w + x];
  return out;
}

/** A one-pixel outline round a sprite's silhouette, in a dark of its own family. */
function outline(p: Pix, colour: ColorName) {
  const filled = (x: number, y: number) => p.get(x, y) !== 0;
  const marks: [number, number][] = [];
  for (let y = 0; y < p.h; y += 1) {
    for (let x = 0; x < p.w; x += 1) {
      if (filled(x, y)) continue;
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) marks.push([x, y]);
    }
  }
  for (const [x, y] of marks) p.set(x, y, colour);
}

function sofa(f: readonly ColorName[], w: readonly ColorName[]): Pix {
  const p = new Pix(94, 38);
  // back: deep-buttoned, rolled at the top
  p.rect(9, 3, 76, 17, f[2]);
  p.hline(10, 83, 3, f[3]);
  p.hline(9, 84, 4, f[3]);
  for (let y = 7; y < 19; y += 4) {
    for (let x = 13 + ((y / 4) % 2) * 4; x < 82; x += 8) {
      p.set(x, y, f[0]);
      p.set(x + 1, y + 1, f[1]);
      p.set(x - 1, y + 1, f[1]);
      p.set(x, y - 1, f[3]);
    }
  }
  // arms: rolled, the near face shaded
  for (const [ax, lit] of [[1, true], [83, false]] as const) {
    p.rect(ax, 10, 10, 20, lit ? f[2] : f[1]);
    p.ellipse(ax + 5, 11, 5.5, 4, (x, y, nx, ny) => (ny < -0.3 && nx < 0.3 ? f[3] : f[2]));
    p.vline(ax + (lit ? 0 : 9), 12, 29, lit ? f[3] : f[0]);
    p.set(ax + 5, 11, f[1]);
  }
  // seat cushions
  for (let i = 0; i < 3; i += 1) {
    const cx = 11 + i * 24;
    p.rect(cx, 19, 24, 7, f[2]);
    p.hline(cx + 1, cx + 22, 19, f[3]);
    p.vline(cx, 19, 25, f[1]);
  }
  p.hline(11, 82, 26, f[1]);
  // base and legs
  p.rect(2, 27, 90, 4, f[1]);
  p.hline(2, 91, 30, f[0]);
  for (const lx of [4, 88, 46]) {
    p.rect(lx, 31, 2, 3, w[1]);
    p.set(lx, 31, w[3]);
  }
  outline(p, "ink1");
  return p;
}

/**
 * A piece hand-finished in OpenPixel (P-6): drawn in the rose ramp (fabric)
 * and in oak (wood1–4), then re-coloured for the chosen swatches by palette
 * swap. rose0–3 become the fabric's four tones and rose4 the tone above
 * them; oak's woodN becomes the wood swatch's (N−1)th tone.
 */
function authored(s: Sprite, f: readonly ColorName[], w: readonly ColorName[]): Pix {
  const swap: Record<string, ColorName> = {};
  for (const [k, name] of Object.entries(s.key)) {
    const m = /^(rose|wood)(\d)$/.exec(name);
    if (!m) continue;
    const i = Number(m[2]);
    swap[k] = m[1] === "rose" ? (i < 4 ? f[i] : above(f[3])) : w[Math.max(0, Math.min(w.length - 1, i - 1))];
  }
  const { w: width, h } = spriteSize(s);
  const p = new Pix(width, h);
  p.sprite(recolour(s, swap), 0, 0);
  return p;
}

/** The next lighter tone of a colour's ramp, or the colour itself at the top. */
function above(c: ColorName): ColorName {
  const m = /^([a-z]+)(\d)$/.exec(c);
  if (!m) return c;
  const n = Number(m[2]) + 1;
  return n < rampLength(m[1]) ? `${m[1]}${n}` : c;
}

/** The code-drawn armchair the OpenPixel one replaced, kept for comparison on the System tab. */
export function armchair(f: readonly ColorName[], w: readonly ColorName[]): Pix {
  // three-quarter view, turned to the right (towards the fire); flippable
  const p = new Pix(46, 44);
  // wing back
  p.rect(6, 2, 22, 26, f[2]);
  p.hline(7, 26, 2, f[3]);
  p.vline(6, 3, 27, f[3]);
  p.rect(26, 4, 4, 20, f[1]);
  // the far wing, seen past the back
  p.rect(28, 6, 6, 16, f[1]);
  p.vline(33, 7, 20, f[0]);
  // seat, deep
  p.rect(8, 24, 30, 8, f[2]);
  p.hline(9, 37, 24, f[3]);
  // near arm, rolled
  p.rect(2, 20, 10, 14, f[2]);
  p.ellipse(7, 21, 5, 3.5, (x, y, nx, ny) => (ny < -0.2 && nx < 0.4 ? f[3] : f[2]));
  p.vline(11, 22, 33, f[0]);
  // front: skirt, legs
  p.rect(10, 32, 30, 5, f[1]);
  p.hline(10, 39, 36, f[0]);
  p.rect(36, 26, 6, 10, f[1]);
  p.ellipse(39, 26, 3, 2.5, f[2]);
  for (const lx of [4, 12, 38]) {
    p.rect(lx, 37, 2, 4, w[1]);
    p.set(lx, 37, w[3]);
  }
  p.rect(3, 34, 9, 3, f[1]);
  // a cushion
  p.rect(14, 18, 10, 7, f[3]);
  p.hline(14, 23, 24, f[2]);
  outline(p, "ink1");
  return p;
}

function coffeeTable(w: readonly ColorName[]): Pix {
  const p = new Pix(54, 22);
  // top, seen a little from above
  p.rect(1, 8, 52, 5, w[3]);
  p.hline(2, 51, 8, w[3]);
  p.hline(1, 52, 12, w[1]);
  p.rect(1, 13, 52, 2, w[2]);
  p.hline(1, 52, 14, w[0]);
  for (const lx of [3, 48]) {
    p.rect(lx, 15, 3, 6, w[1]);
    p.vline(lx, 15, 20, w[2]);
  }
  p.hline(6, 47, 18, w[1]);
  // things on it: books and a teapot
  p.rect(8, 4, 12, 2, "wine2");
  p.rect(9, 2, 10, 2, "sage2");
  p.hline(9, 18, 2, "sage3");
  p.hline(8, 19, 6, "cream1");
  p.ellipse(36, 5, 5, 3.5, (x, y, nx, ny) => (ny < -0.2 && nx < 0.2 ? "white3" : "white1"));
  p.rect(41, 3, 3, 1, "white1");
  p.set(36, 1, "white2");
  p.rect(30, 6, 2, 2, "white1");
  outline(p, "ink1");
  return p;
}

/** The code-drawn floor lamp the OpenPixel one replaced. */
export function floorLamp(f: readonly ColorName[], on: boolean): Pix {
  const p = new Pix(20, 64);
  // shade: lit from inside when on
  const shade = on ? ["lamp0", "lamp1", "lamp2"] : [f[1], f[2], f[3]];
  for (let y = 2; y < 16; y += 1) {
    const inset = Math.round((15 - y) * 0.35);
    for (let x = 2 + inset; x < 18 - inset; x += 1) p.set(x, y, x < 6 + inset ? shade[2] : x > 13 - inset ? shade[0] : shade[1]);
  }
  p.hline(2, 17, 16, f[0]);
  // brass stem and foot
  p.vline(9, 17, 59, "gold2");
  p.vline(10, 17, 59, "gold1");
  p.set(9, 30, "gold4");
  p.ellipse(10, 60, 6, 2, (x, y, nx, ny) => (ny < 0 ? "gold3" : "gold1"));
  outline(p, "ink1");
  return p;
}

function bookshelf(w: readonly ColorName[]): Pix {
  const p = new Pix(60, 72);
  p.rect(1, 1, 58, 70, w[1]);
  p.vline(1, 1, 70, w[3]);
  p.hline(1, 58, 1, w[3]);
  p.vline(58, 1, 70, w[0]);
  const r = rng(17);
  const spines: ColorName[] = ["wine2", "sage2", "blue2", "butter1", "rose2", "lilac2", "cream1", "slate2", "wood4", "gold3"];
  for (let shelf = 0; shelf < 4; shelf += 1) {
    const top = 4 + shelf * 17;
    p.rect(4, top, 52, 14, w[0]);
    p.hline(4, 55, top + 14, w[3]);
    p.hline(4, 55, top + 15, w[2]);
    let x = 5;
    while (x < 54) {
      if (shelf === 2 && x > 36 && x < 46) {
        // a little vase on this shelf
        p.rect(39, top + 7, 5, 7, "white1");
        p.vline(39, top + 7, top + 13, "white3");
        p.set(41, top + 5, "rose3");
        p.set(40, top + 4, "leaf3");
        p.set(42, top + 6, "white3");
        x = 47;
        continue;
      }
      const bw = 2 + Math.round(r() * 2);
      const bh = 9 + Math.round(r() * 4);
      const c = spines[Math.floor(r() * spines.length)];
      if (r() < 0.12) {
        // one leaning book
        p.line(x, top + 13, x + 4, top + 13 - bh + 2, c);
        p.line(x + 1, top + 13, x + 5, top + 13 - bh + 2, c);
        x += 6;
        continue;
      }
      p.rect(x, top + 14 - bh, bw, bh, c);
      p.vline(x, top + 14 - bh, top + 13, "ink2");
      if (bh > 10) p.hline(x + 1, x + bw - 1, top + 16 - bh, "cream1");
      x += bw + (r() < 0.2 ? 1 : 0);
    }
  }
  p.rect(1, 70, 58, 1, w[0]);
  outline(p, "ink1");
  return p;
}

function fern(): Pix {
  const p = new Pix(28, 34);
  // pot
  p.rect(8, 22, 12, 10, "brick2");
  p.vline(8, 22, 31, "brick3");
  p.vline(19, 22, 31, "brick1");
  p.hline(7, 20, 22, "brick3");
  p.hline(7, 20, 23, "brick1");
  // fronds arching out, lit on top
  const fronds: [number, number][] = [[-12, -6], [-9, -14], [-3, -18], [3, -18], [9, -14], [12, -6], [-6, -10], [6, -10]];
  for (const [dx, dy] of fronds) {
    const steps = 14;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = Math.round(14 + dx * t);
      const y = Math.round(22 + dy * Math.sin(t * Math.PI * 0.62) + t * t * 6);
      p.set(x, y, i % 3 === 0 ? "leaf4" : "leaf3");
      if (i > 2 && i < steps) {
        p.set(x, y + 1, "leaf2");
        if (i % 2) p.set(x + Math.sign(dx), y - 1, "leaf4");
      }
    }
  }
  outline(p, "ink1");
  return p;
}

function rug(f: readonly ColorName[]): Pix {
  const p = new Pix(96, 64);
  // a braided oval on the floor: concentric rings, foreshortened
  p.ellipse(48, 32, 46, 24, (x, y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    const ring = Math.floor(d * 5);
    const tones = [f[2], "cream1", f[1], f[3], f[2]];
    const c = tones[ring % tones.length];
    // the braid: every other ring has a twist, two pixels long
    const twist = ring % 2 === 1 && (x + y) % 4 === 0;
    return twist ? f[0] : c;
  });
  // its far edge sits a little in shadow
  p.ellipse(48, 32, 46, 24, (x, y, nx, ny) => (ny < -0.8 ? f[0] : null));
  return p;
}

function painting(w: readonly ColorName[]): Pix {
  const p = new Pix(56, 36);
  p.rect(0, 0, 56, 36, "gold2");
  p.hline(0, 55, 0, "gold4");
  p.vline(0, 0, 35, "gold3");
  p.hline(0, 55, 35, "gold0");
  p.vline(55, 0, 35, "gold1");
  p.rect(3, 3, 50, 30, w[0]);
  // the meadow, small: sky, hills, a tree, flowers
  for (let y = 4; y < 32; y += 1) for (let x = 4; x < 52; x += 1) p.set(x, y, y < 14 ? (y < 9 ? "water4" : "water5") : y < 20 ? "sage3" : y < 25 ? "grass4" : "grass3");
  p.clump(40, 16, 6, 5, ["leaf1", "leaf2", "leaf3", "leaf4"], 5);
  p.vline(40, 20, 24, "bark2");
  for (let i = 0; i < 9; i += 1) p.set(8 + i * 4, 27 + (i % 2), ["rose3", "white3", "blue3"][i % 3]);
  p.set(14, 8, "white3");
  p.hline(13, 16, 9, "white2");
  return p;
}

function clock(w: readonly ColorName[]): Pix {
  const p = new Pix(22, 30);
  p.ellipse(11, 11, 10, 10, (x, y, nx, ny) => (ny < -0.4 && nx < 0.2 ? w[3] : w[1]));
  p.ellipse(11, 11, 7.5, 7.5, (x, y, nx, ny) => (ny < -0.3 && nx < 0 ? "cream2" : "cream1"));
  for (const [dx, dy] of [[0, -6], [6, 0], [0, 6], [-6, 0]]) p.set(11 + dx, 11 + dy, "ink2");
  p.line(11, 11, 11, 6, "ink1");
  p.line(11, 11, 14, 12, "ink1");
  p.rect(9, 21, 5, 7, w[1]);
  p.vline(11, 21, 26, "gold3");
  p.ellipse(11, 27, 2, 2, "gold3");
  outline(p, "ink1");
  return p;
}

/* ------------------------------------------------------------------ room */

let shellCache: Pix | null = null;
const p_plaster3 = idx("plaster3");
const p_stone3 = idx("stone3");

/** The room without its furnishings: ceiling, walls, the door, the hearth, the window, the floor. */
function shell(): Pix {
  if (shellCache) return shellCache;
  const p = new Pix(RW, RH);
  const r = rng(3);
  // back wall: sprigged wallpaper above a panelled dado
  for (let y = 0; y < FLOOR_Y; y += 1) {
    for (let x = 0; x < RW; x += 1) {
      p.set(x, y, "plaster3");
      // a small sprig every 12 px, staggered
      const gx = (x + (Math.floor(y / 12) % 2) * 6) % 12;
      const gy = y % 12;
      if (gx === 5 && gy === 5) p.set(x, y, "sage2");
      if (gx === 6 && gy === 4) p.set(x, y, "rose3");
      if (gx === 4 && gy === 6) p.set(x, y, "sage3");
    }
  }
  // the light falls off towards the ceiling and the corners
  for (let y = 0; y < FLOOR_Y; y += 1) for (let x = 0; x < RW; x += 1) {
    const edge = Math.min(x, RW - x) < 18 || y < 16;
    if (edge && p.get(x, y) === p_plaster3) p.set(x, y, "plaster2");
  }
  // dado rail and panelling
  p.rect(0, 103, RW, 26, "wood3");
  p.hline(0, RW, 102, "wood5");
  p.hline(0, RW, 103, "wood1");
  for (let x = 4; x < RW; x += 32) {
    p.rect(x + 3, 107, 24, 18, "wood2");
    p.hline(x + 3, x + 26, 107, "wood1");
    p.vline(x + 3, 107, 124, "wood1");
    p.hline(x + 3, x + 26, 125, "wood4");
    p.vline(x + 27, 107, 125, "wood4");
  }
  // skirting
  p.rect(0, FLOOR_Y - 3, RW, 3, "wood1");
  // ceiling beams
  p.rect(0, 0, RW, 9, "wood1");
  p.hline(0, RW, 9, "wood0");
  p.hline(0, RW, 1, "wood2");
  for (let x = 30; x < RW; x += 96) {
    p.rect(x, 0, 10, 12, "wood2");
    p.vline(x, 0, 11, "wood3");
    p.hline(x, x + 9, 12, "wood0");
  }
  // floorboards: long planks across, staggered joints, darker under the wall
  for (let y = FLOOR_Y; y < RH; y += 1) {
    const plank = Math.floor((y - FLOOR_Y) / 6);
    const into = (y - FLOOR_Y) % 6;
    for (let x = 0; x < RW; x += 1) {
      const joint = (x + plank * 37) % 88 === 0;
      let c: ColorName = into === 5 || joint ? "wood1" : into === 0 ? "wood4" : plank % 3 === 1 ? "wood3" : "wood3";
      if (into > 0 && into < 5 && (x * 7 + plank * 13) % 29 === 0) c = "wood2";
      p.set(x, y, c);
    }
  }
  // the floor darkens towards the wall: two solid courses, no stipple
  for (let x = 0; x < RW; x += 1) {
    p.set(x, FLOOR_Y, "wood0");
    for (let y = FLOOR_Y + 1; y < FLOOR_Y + 5; y += 1) if (p.get(x, y) === idx("wood3")) p.set(x, y, "wood2");
  }
  // side walls of the cut-away
  for (const [x0, x1, dark] of [[0, 6, "plaster1"], [RW - 6, RW, "plaster0"]] as const) {
    p.rect(x0, 0, x1 - x0, FLOOR_Y, dark);
    p.rect(x0, FLOOR_Y, x1 - x0, RH - FLOOR_Y, "wood1");
  }

  // the door (cols 0–1)
  const dx = ROOM_X + 14;
  p.rect(dx - 3, 52, 42, FLOOR_Y - 52, "wood1");
  p.rect(dx, 55, 36, FLOOR_Y - 55, "wood3");
  p.vline(dx, 55, FLOOR_Y - 1, "wood4");
  for (const [px, py, pw, ph] of [[4, 6, 12, 20], [20, 6, 12, 20], [4, 34, 12, 34], [20, 34, 12, 34]]) {
    p.rect(dx + px, 55 + py, pw, ph, "wood2");
    p.hline(dx + px, dx + px + pw - 1, 55 + py + ph, "wood4");
    p.vline(dx + px + pw, 55 + py, 55 + py + ph, "wood4");
  }
  p.set(dx + 31, 92, "gold4");
  p.set(dx + 31, 93, "gold2");

  // the hearth (cols 4–6): a stone chimney breast, a mantel, the firebox
  const hx = ROOM_X + 4 * CELL;
  const hw = 3 * CELL;
  for (let y = 10; y < FLOOR_Y; y += 1) {
    const course = Math.floor(y / 6);
    for (let x = hx + 4; x < hx + hw - 4; x += 1) {
      const seam = y % 6 === 0 || (x + course * 7) % 14 === 0;
      const t = (x - hx - 4) / (hw - 8);
      p.set(x, y, seam ? "stone1" : t < 0.12 ? "stone4" : t > 0.88 ? "stone2" : "stone3");
    }
  }
  for (let i = 0; i < 30; i += 1) {
    const x = Math.round(hx + 6 + r() * (hw - 14));
    const y = Math.round(12 + r() * 110);
    if (p.get(x, y) === p_stone3) p.set(x, y, r() < 0.5 ? "stone4" : "stone2");
  }
  // mantel shelf
  p.rect(hx, 74, hw, 5, "wood3");
  p.hline(hx, hx + hw - 1, 74, "wood5");
  p.hline(hx, hx + hw - 1, 78, "wood1");
  p.rect(hx + 2, 79, hw - 4, 2, "wood1");
  // firebox
  const fx = hx + 22;
  const fw = hw - 44;
  p.rect(fx - 3, 90, fw + 6, FLOOR_Y - 90, "stone1");
  p.rect(fx, 93, fw, FLOOR_Y - 93, "ink0");
  p.ellipse(fx + fw / 2, 93, fw / 2, 5, (x, y) => (y < 93 ? "stone1" : null));
  for (let y = 98; y < FLOOR_Y; y += 4) p.hline(fx + 2, fx + fw - 3, y, "ink1");
  // hearthstone
  p.rect(hx + 8, FLOOR_Y, hw - 16, 9, "stone2");
  p.hline(hx + 8, hx + hw - 9, FLOOR_Y, "stone4");
  p.hline(hx + 8, hx + hw - 9, FLOOR_Y + 8, "stone0");
  // things on the mantel (its three spots): candles, a little clock, a jug of flowers
  candle(p, hx + 14, 73);
  candle(p, hx + 18, 73, 4);
  p.rect(hx + 42, 64, 12, 10, "wood2");
  p.ellipse(hx + 48, 68, 4, 4, "cream2");
  p.set(hx + 48, 66, "ink1");
  p.set(hx + 49, 68, "ink1");
  p.hline(hx + 41, hx + 54, 63, "wood4");
  p.rect(hx + 72, 66, 7, 8, "white1");
  p.vline(hx + 72, 66, 73, "white3");
  for (const [bx, by, c] of [[73, 62, "blue3"], [76, 61, "white3"], [71, 63, "blue2"], [78, 63, "rose3"], [75, 59, "blue4"]] as const) {
    p.set(hx + bx, by, c);
    p.set(hx + bx + 1, by + 1, "leaf3");
  }

  // the window (wall cols 8–10): mullioned, a deep sill, the garden beyond
  const wx = ROOM_X + 8 * CELL + 6;
  const ww = 3 * CELL - 12;
  const wy = 38;
  const wh = 62;
  p.rect(wx - 4, wy - 4, ww + 8, wh + 8, "cream0");
  for (let y = wy; y < wy + wh; y += 1) {
    for (let x = wx; x < wx + ww; x += 1) {
      const t = (y - wy) / wh;
      const hill = wy + wh * 0.62 + Math.sin((x - wx) / 9) * 2.5;
      let c: ColorName = t < 0.35 ? "glass0" : t < 0.6 ? "glass1" : "glass2";
      if (y > hill) c = y > hill + 6 ? "leaf2" : "far1";
      if (y > hill + 13) c = "grass3";
      p.set(x, y, c);
    }
  }
  p.clump(wx + ww - 16, wy + wh * 0.55, 9, 8, ["leaf0", "leaf1", "leaf2", "leaf3"], 8);
  for (let x = wx; x < wx + ww; x += 1) if ((x - wx) % 28 === 27) p.vline(x, wy, wy + wh - 1, "cream1");
  p.hline(wx, wx + ww - 1, wy + Math.floor(wh / 2), "cream1");
  for (let i = 0; i < ww; i += 1) if (i % 9 === 0) p.set(wx + i, wy + 3, "glass2");
  p.rect(wx - 6, wy + wh + 3, ww + 12, 4, "cream1");
  p.hline(wx - 6, wx + ww + 5, wy + wh + 3, "cream2");
  p.hline(wx - 6, wx + ww + 5, wy + wh + 6, "plaster1");
  // a pot of herbs on the sill (its one spot)
  p.rect(wx + 4, wy + wh - 4, 7, 7, "brick2");
  p.hline(wx + 3, wx + 11, wy + wh - 4, "brick3");
  p.clump(wx + 7, wy + wh - 7, 4, 3, ["leaf2", "leaf3", "leaf4"], 2);

  shellCache = p;
  return p;
}


function candle(p: Pix, x: number, base: number, h = 6) {
  p.rect(x, base - h, 2, h, "cream2");
  p.vline(x, base - h, base - 1, "white3");
  p.set(x, base - h - 1, "flame3");
  p.set(x, base - h - 2, "flame4");
  p.glow(x + 1, base - h - 1, 18, 0.7, "warm");
}

export type RoomLife = { fire: boolean };

/** The room with its furnishings, lit. Recomposed when anything changes, never per frame. */
export function livingRoom(pieces: readonly Placed[], life: RoomLife, book: AssetBook): Scene {
  const base = shell().crop(0, 0, RW, RH);
  const overlays: Overlay[] = [];
  const hx = ROOM_X + 4 * CELL;
  const fx = hx + 22;
  const fw = 3 * CELL - 44;
  // the fire: logs always; flames, embers and light when lit
  p_logs(base, fx, fw);
  base.fill(1.3);
  if (life.fire) base.glow(fx + fw / 2, 118, 160, 1.75, "warm", 0.6);
  // furnishings in paint order: rugs, the wall, then the floor from the back
  const ordered = [...pieces].sort((a, b) => pieceBox(a, book).z - pieceBox(b, book).z);
  for (const p of ordered) {
    const box = pieceBox(p, book);
    const art = drawPiece(p, book);
    const t = PIECE_TYPES[p.kind];
    if (t.layer === "floor") shadowUnder(base, box.x, box.y + box.h, box.w);
    base.blit(art, box.x + Math.round((box.w - art.w) / 2), t.layer === "wall" ? box.y + Math.round((box.h - art.h) / 2) : box.y);
    if (t.glow && p.on) base.glow(box.x + box.w / 2, box.y + 9, 110, 1.3, "warm", 0.8);
  }
  // a candle's own light (drawn in the shell, re-applied here so it's in this light buffer)
  base.glow(hx + 15, 66, 18, 0.7, "warm");
  base.glow(hx + 19, 68, 16, 0.6, "warm");
  if (life.fire) {
    const frames = [0, 1, 2, 3].map((k) => {
      const f = base.crop(fx, 96, fw, 33);
      flames(f, fw, k);
      return f;
    });
    overlays.push({ id: "fire", x: fx, y: 96, frames, duration: 0.72 });
  }
  // sunlight through the window by day: a pale patch on the floor (an overlay, day only)
  const wx = ROOM_X + 8 * CELL + 6;
  const patch = base.crop(wx - 34, FLOOR_Y + 6, 110, 50);
  for (let y = 0; y < patch.h; y += 1) {
    const x0 = 34 - Math.round(y * 0.7);
    for (let x = x0; x < x0 + 82; x += 1) {
      const c = patch.get(x, y);
      const lighter = LIGHTER.get(c);
      if (lighter && bayer(x, y) < 0.85 - (y / patch.h) * 0.6) patch.set(x, y, lighter);
    }
  }
  overlays.push({ id: "sunlight", x: wx - 34, y: FLOOR_Y + 6, frames: [patch], duration: 1, phases: ["day"] });
  const motes: Mote[] = [
    { x: wx + 22, y: 112, path: [[0, 0], [2, 3], [1, 7], [3, 11], [2, 14]], duration: 11, delay: 0, colour: "cream2", phases: ["day"] },
    { x: wx + 48, y: 104, path: [[0, 0], [-1, 4], [1, 8], [0, 12]], duration: 13, delay: -4, colour: "cream2", phases: ["day"] },
    { x: wx + 8, y: 120, path: [[0, 0], [2, 2], [1, 6], [3, 9]], duration: 12, delay: -8, colour: "cream1", phases: ["day"] },
  ];
  return { base, overlays, motes, stars: [] };
}

const LIGHTER = new Map<number, ColorName>([
  [idx("wood1"), "wood2"], [idx("wood2"), "wood3"], [idx("wood3"), "wood4"], [idx("wood4"), "wood5"],
]);

function shadowUnder(p: Pix, x: number, base: number, w: number) {
  const steps = new Map<number, ColorName>([[idx("wood3"), "wood2"], [idx("wood4"), "wood2"], [idx("wood2"), "wood1"], [idx("wood1"), "wood0"]]);
  for (let y = base - 3; y <= base + 1; y += 1) {
    for (let xx = x + 1; xx < x + w + 3; xx += 1) {
      const to = steps.get(p.get(xx, y));
      if (to && (y >= base - 1 || (xx > x + 2 && xx < x + w))) p.set(xx, y, to);
    }
  }
}

function p_logs(p: Pix, fx: number, fw: number) {
  p.rect(fx + 4, FLOOR_Y - 6, fw - 8, 4, "wood1");
  p.hline(fx + 4, fx + fw - 5, FLOOR_Y - 6, "wood3");
  p.rect(fx + 8, FLOOR_Y - 10, fw - 16, 4, "wood2");
  p.hline(fx + 8, fx + fw - 9, FLOOR_Y - 10, "wood4");
  p.ellipse(fx + 6, FLOOR_Y - 4, 2, 2, "wood4");
  p.ellipse(fx + fw - 9, FLOOR_Y - 8, 2, 2, "wood4");
  p.hline(fx + 2, fx + fw - 3, FLOOR_Y - 1, "ink1");
}

/** Four frames of flame: tongues that rise and narrow, never the same twice in a row. */
function flames(f: Pix, fw: number, k: number) {
  const r = rng(90 + k);
  const bottom = 33 - 9;
  const tongues = 5;
  for (let i = 0; i < tongues; i += 1) {
    const cx = 6 + ((fw - 12) * (i + 0.5)) / tongues + (r() - 0.5) * 3;
    const h = 9 + r() * 9 + (i === 2 ? 5 : 0);
    for (let y = 0; y < h; y += 1) {
      const t = y / h;
      const half = Math.max(0, (1 - t) * 3.4 - 0.3);
      const sway = Math.sin(t * 3 + k * 1.7 + i) * t * 1.6;
      for (let x = Math.round(cx - half + sway); x <= Math.round(cx + half + sway); x += 1) {
        const edge = Math.abs(x - cx - sway) / (half + 0.01);
        const c: ColorName = t > 0.78 ? "flame1" : edge > 0.7 ? "flame1" : t > 0.5 ? "flame2" : edge > 0.35 ? "flame3" : "flame4";
        f.set(x, bottom - y, c);
      }
    }
  }
  // embers in the logs
  for (let i = 0; i < 6; i += 1) f.set(Math.round(5 + r() * (fw - 10)), 33 - 4 - Math.round(r() * 3), r() < 0.5 ? "flame2" : "flame3");
  // a spark or two above
  if (k % 2 === 0) f.set(Math.round(fw / 2 + (r() - 0.5) * 10), 3 + Math.round(r() * 4), "flame3");
}
