/**
 * The cottage's rooms in pixel art (phase 2): the living room, the kitchen
 * and its dining nook, the bedroom under the eaves. One indexed picture per
 * room, on the room's own geometry (scene/house.ts: the back wall, the floor
 * receding to it, the side walls and the ceiling), so every tap area, grid
 * cell and placed piece stays exactly where it was.
 *
 * Each renovation category is drawn in each of its steps (as found, half
 * done, restored), and the finishes are palette ramps and small patterns,
 * never pictures of their own. Day, evening and night are palette swaps;
 * lamps, the fire, the range and candles are lights, so a room after dark
 * is lamplit and readable rather than dimmed under a tint.
 *
 * Nothing here decides anything: steps, finishes, the lamp, the fire, the
 * window and every placed piece come from the snapshot (house/look.ts,
 * house/life.ts), and where pieces stand from layoutRoom.
 */
import type { RoomGrid } from "../../catalog";
import type { FinishId, FinishSlot, FurnishingId, HouseCategory, MaterialPart, Mood, RoomId, SwatchId } from "../../constants";
import { floorPoint, SHELL, WINDOW_FRAMES } from "../../scene/house";
import type { Layer } from "../core";
import { outline } from "../kit";
import { NAMES, idx, type ColorName, type Phase } from "../palette";
import { Pix, bayer, rng } from "../pix";
import type { AssetBook } from "../registry";
import { artOf, generated, type Animation, type Art, type Drawable, type Light, type SceneSpec } from "../scene";
import { materialRamps, paintCurtains, paintRug, pieceArt, type PieceLife, type PieceSize } from "../furniture";

export const HOUSE_ART_CATEGORIES = ["furniture", "environment"] as const;

/** A placed piece, where the room lays it out (scene units), with its life. */
export type RoomPiece = {
  id: string;
  type: FurnishingId;
  layer: "floor" | "rug" | "wall" | "surface" | "window";
  w: number;
  d: number;
  col: number | null;
  row: number | null;
  /** Its standing point and scale (layoutRoom). */
  x: number;
  y: number;
  scale: number;
  /** What it stands on, for the depth order: the parent's foot row (scene units), else its own. */
  depthY: number;
  size: PieceSize;
  flipped: boolean;
  materials: Partial<Record<MaterialPart, SwatchId>>;
  life: PieceLife;
  /** Drawn see-through: where a piece being arranged would go. */
  ghost?: boolean;
};

export type RoomView = {
  room: RoomId;
  phase: Phase;
  steps: Record<HouseCategory, number>;
  finishes: Partial<Record<FinishSlot, FinishId>>;
  lampOn: boolean;
  burning: boolean;
  kettle: boolean;
  windowOpen: boolean;
  mood: Mood;
  rain: boolean;
  grid: RoomGrid | null;
  pieces: RoomPiece[];
};

/* --------------------------------------------------------------- geometry */

/** The shell in art pixels. */
const L = SHELL.left / 4;
const R = SHELL.right / 4;
const T = SHELL.top / 4;
const F = SHELL.floor / 4;
const W = 400;
const H = 225;
const a = (n: number) => Math.round(n / 4);

/** A floor point (u across, v from the back wall) in art pixels. */
const fp = (u: number, v: number) => {
  const q = floorPoint(u, v);
  return { x: q.x / 4, y: q.y / 4 };
};

/** Where a floor pixel is on the floor: u across, v from the back (inverse of floorPoint). */
function floorUV(x: number, y: number): { u: number; v: number } | null {
  if (y < F) return null;
  const depth = (y - F) / (H - F);
  const left = L - L * depth;
  const right = R + (W - R) * depth;
  const u = (x - left) / (right - left);
  if (u < 0 || u > 1) return null;
  return { u, v: Math.pow(depth, 1 / 1.18) };
}

function fillPoly(p: Pix, pts: { x: number; y: number }[], colour: (x: number, y: number) => ColorName | null) {
  const ys = pts.map((q) => q.y);
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(p.h - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y += 1) {
    const cy = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      if ((p0.y <= cy && p1.y > cy) || (p1.y <= cy && p0.y > cy)) xs.push(p0.x + ((cy - p0.y) / (p1.y - p0.y)) * (p1.x - p0.x));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x += 1) {
        const c = colour(x, y);
        if (c) p.set(x, y, c);
      }
    }
  }
}

/** One step darker along its own ramp. */
function darker(p: Pix, x: number, y: number) {
  const i = p.get(x, y);
  if (!i) return;
  const m = /^([a-z]+)(\d)$/.exec(NAMES[i - 1]);
  if (m && Number(m[2]) > 0) p.set(x, y, `${m[1]}${Number(m[2]) - 1}`);
}

/** One step lighter along its own ramp (for light falling through a window). */
function lighter(p: Pix, x: number, y: number) {
  const i = p.get(x, y);
  if (!i) return;
  const name = NAMES[i - 1];
  const m = /^([a-z]+)(\d)$/.exec(name);
  if (!m) return;
  const next = `${m[1]}${Number(m[2]) + 1}`;
  if (NAMES.includes(next)) p.set(x, y, next);
}

/** Scattered texture: a stable pseudo-random value per pixel (never a regular grid). */
const speck = (x: number, y: number, salt = 0) => {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/* ----------------------------------------------------------------- looks */

type Tones = readonly [ColorName, ColorName, ColorName];
type WallLook = { tones: Tones; pattern?: "sprig" | "wildrose" | "stars" };
type FloorLook = { kind: "boards" | "flags" | "tiles" | "chequer"; a: ColorName; b: ColorName; line: ColorName };

const WALL_DEFAULT: Record<RoomId, WallLook> = {
  living: { tones: ["plaster2", "plaster3", "plaster4"] },
  kitchen: { tones: ["plaster3", "cream0", "cream1"] },
  bedroom: { tones: ["plaster3", "cream0", "cream1"] },
};
const WALLS: Partial<Record<FinishId, WallLook>> = {
  "wall-sage": { tones: ["sage2", "sage3", "sage4"] },
  "wall-rose": { tones: ["rose2", "rose3", "rose4"] },
  "wall-ochre": { tones: ["gold2", "gold3", "gold4"] },
  "wall-twilight": { tones: ["lilac1", "lilac2", "lilac3"] },
  "wall-sprig": { tones: ["plaster3", "cream0", "cream1"], pattern: "sprig" },
  "wall-wildrose": { tones: ["plaster3", "cream0", "cream1"], pattern: "wildrose" },
  "wall-stars": { tones: ["slate0", "slate1", "slate2"], pattern: "stars" },
};
const FLOOR_DEFAULT: Record<RoomId, FloorLook> = {
  living: { kind: "boards", a: "wood4", b: "wood3", line: "wood2" },
  kitchen: { kind: "flags", a: "stone4", b: "stone3", line: "stone1" },
  bedroom: { kind: "boards", a: "wood5", b: "wood4", line: "wood3" },
};
const FLOORS: Partial<Record<FinishId, FloorLook>> = {
  "floor-limed": { kind: "boards", a: "plaster3", b: "plaster2", line: "plaster1" },
  "floor-painted": { kind: "boards", a: "sage3", b: "sage2", line: "sage1" },
  "floor-chequer": { kind: "chequer", a: "cream1", b: "ink2", line: "ink1" },
  "floor-terracotta": { kind: "tiles", a: "brick3", b: "brick2", line: "brick1" },
};
type Textile = { main: ColorName; shade: ColorName; accent: ColorName; pattern?: "gingham" | "damask" };
const TEXTILE_DEFAULT: Textile = { main: "plaster3", shade: "plaster2", accent: "plaster1" };
const TEXTILES: Partial<Record<FinishId, Textile>> = {
  "textile-rose": { main: "rose3", shade: "rose2", accent: "rose4" },
  "textile-moss": { main: "grass3", shade: "grass2", accent: "sage4" },
  "textile-gingham": { main: "blue3", shade: "blue2", accent: "cream2", pattern: "gingham" },
  "textile-midnight": { main: "slate1", shade: "slate0", accent: "gold3" },
  "textile-plum": { main: "lilac1", shade: "lilac0", accent: "lilac3", pattern: "damask" },
};
type Glass = "clear" | "leaded" | "butterfly";

function looks(v: RoomView) {
  const s = v.steps;
  const wall = s.walls >= 2 ? (v.finishes.wall && WALLS[v.finishes.wall]) || WALL_DEFAULT[v.room] : WALL_DEFAULT[v.room];
  const floor = s.floor >= 2 ? (v.finishes.floor && FLOORS[v.finishes.floor]) || FLOOR_DEFAULT[v.room] : FLOOR_DEFAULT[v.room];
  const textile = (v.finishes.textile && TEXTILES[v.finishes.textile]) || TEXTILE_DEFAULT;
  const glass: Glass = s.window >= 1 ? (v.finishes.window === "window-leaded" ? "leaded" : v.finishes.window === "window-butterfly" ? "butterfly" : "clear") : "clear";
  return { wall, floor, textile, glass };
}

const textileAt = (t: Textile, x: number, y: number): ColorName => {
  if (t.pattern === "gingham") return (x >> 1) % 2 && (y >> 1) % 2 ? t.shade : (x >> 1) % 2 || (y >> 1) % 2 ? t.main : t.accent;
  if (t.pattern === "damask") return (x + y * 2) % 7 === 0 || (x * 2 - y) % 9 === 0 ? t.accent : t.main;
  return bayer(x, y) < 0.12 ? t.accent : t.main;
};

/** A wallpaper's motif at a pixel, if any (the finished wall). */
function patternAt(look: WallLook, x: number, y: number): ColorName | null {
  if (look.pattern === "sprig") {
    const tx = x % 12;
    const ty = (y + (Math.floor(x / 12) % 2) * 6) % 12;
    if (tx === 5 && ty >= 3 && ty <= 5) return "sage2";
    if ((tx === 4 || tx === 6) && ty === 3) return "sage3";
  }
  if (look.pattern === "wildrose") {
    const tx = x % 14;
    const ty = (y + (Math.floor(x / 14) % 2) * 7) % 14;
    if (tx === 6 && ty === 5) return "rose3";
    if ((tx === 5 || tx === 7) && ty === 5) return "rose2";
    if (tx === 6 && (ty === 4 || ty === 6)) return "rose2";
    if (tx === 8 && ty === 7) return "sage2";
  }
  if (look.pattern === "stars") {
    const tx = x % 11;
    const ty = (y + (Math.floor(x / 11) % 3) * 4) % 13;
    if (tx === 5 && ty === 6) return "gold3";
    if (tx === 2 && ty === 1) return "white1";
  }
  return null;
}

/**
 * A small sample of a finish for the decorate panel, in the room's own
 * pixels: a patch of wall, a few boards or tiles, a fold of cloth, a pane.
 * No finish chosen means the room's default.
 */
export function finishSample(room: RoomId, slot: FinishSlot, id: FinishId | null): Pix {
  const S = 12;
  const p = new Pix(S, S);
  if (slot === "wall") {
    const look = (id && WALLS[id]) || WALL_DEFAULT[room];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, patternAt(look, x + 2, y + 2) ?? look.tones[1]);
    p.hline(0, S - 1, S - 1, look.tones[0]);
  } else if (slot === "floor") {
    const f = (id && FLOORS[id]) || FLOOR_DEFAULT[room];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        let c: ColorName;
        if (f.kind === "boards") {
          const row = Math.floor(y / 3);
          const seam = y % 3 === 2 || (x + row * 5) % 11 === 0;
          c = seam ? f.line : (row % 3 === 1 ? f.b : f.a);
        } else {
          const n = f.kind === "flags" ? 7 : f.kind === "tiles" ? 5 : 7;
          const shift = f.kind === "flags" && Math.floor(y / n) % 2 ? 3 : 0;
          const ci = Math.floor((x + shift) / n);
          const ri = Math.floor(y / n);
          const seam = (x + shift) % n === n - 1 || y % n === n - 1;
          c = f.kind === "chequer" ? ((ci + ri) % 2 ? f.b : f.a) : seam ? f.line : (ci * 7 + ri * 3) % 5 === 0 ? f.b : f.a;
        }
        p.set(x, y, c);
      }
  } else if (slot === "textile") {
    const t = (id && TEXTILES[id]) || TEXTILE_DEFAULT;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, x === 9 || x === 10 ? t.shade : textileAt(t, x, y));
  } else {
    const glass: Glass = id === "window-leaded" ? "leaded" : id === "window-butterfly" ? "butterfly" : "clear";
    p.rect(0, 0, S, S, "wood2");
    p.rect(1, 1, S - 2, S - 2, "water5");
    p.hline(1, S - 2, 6, "wood2");
    p.vline(6, 1, S - 2, "wood2");
    if (glass === "leaded") for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) if (x !== 6 && y !== 6 && ((x + y) % 4 === 0 || (x - y + 16) % 4 === 0)) p.set(x, y, "stone2");
    if (glass === "butterfly") {
      p.set(3, 3, "blue3"); p.set(5, 3, "blue3"); p.set(4, 4, "ink2"); p.set(3, 5, "blue2"); p.set(5, 5, "blue2");
    }
    p.set(9, 2, "white2");
    p.set(8, 3, "white2");
  }
  return p;
}

/* --------------------------------------------------------------- the shell */

function ceiling(p: Pix, attic: boolean, tone: Tones) {
  fillPoly(p, [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: R, y: T }, { x: L, y: T }], (x, y) => (y >= T - 1 ? tone[0] : tone[1]));
  if (attic) {
    // the slopes of the roof, down to the walls
    fillPoly(p, [{ x: L, y: T }, { x: 470 / 4, y: T }, { x: L, y: 310 / 4 }], () => tone[2]);
    fillPoly(p, [{ x: R, y: T }, { x: 1130 / 4, y: T }, { x: R, y: 310 / 4 }], () => tone[1]);
    p.line(L, 310 / 4, 470 / 4, T, tone[0]);
    p.line(R, 310 / 4, 1130 / 4, T, tone[0]);
  }
}

function backWall(attic: boolean): { x: number; y: number }[] {
  if (!attic) return [{ x: L, y: T }, { x: R, y: T }, { x: R, y: F }, { x: L, y: F }];
  return [{ x: L, y: 310 / 4 }, { x: 470 / 4, y: T }, { x: 1130 / 4, y: T }, { x: R, y: 310 / 4 }, { x: R, y: F }, { x: L, y: F }];
}

function walls(p: Pix, v: RoomView, look: WallLook, attic: boolean) {
  const step = v.steps.walls;
  const rand = rng(v.room.length * 31 + 7);
  const tones: Tones = step === 0 ? ["plaster1", "plaster2", "plaster3"] : step === 1 ? ["plaster2", "plaster3", "plaster4"] : look.tones;
  // the side walls, a step darker
  fillPoly(p, [{ x: 0, y: 0 }, { x: L, y: T }, { x: L, y: F }, { x: 0, y: H }], (x, y) => (x >= Math.floor(L) - 1 || speck(x, y, 1) < 0.012 ? tones[0] : tones[1]));
  fillPoly(p, [{ x: W, y: 0 }, { x: R, y: T }, { x: R, y: F }, { x: W, y: H }], (x, y) => (x <= Math.ceil(R) || speck(x, y, 2) > 0.012 ? tones[0] : tones[1]));
  // the back wall
  fillPoly(p, backWall(attic), (x, y) => {
    if (step === 0) {
      // faded striped paper
      const stripe = (x % 16) < 5 ? tones[0] : x % 16 === 8 ? tones[0] : tones[1];
      return (x % 16 === 2 && y % 16 === 4) ? "rose2" : stripe;
    }
    const mark = step >= 2 ? patternAt(look, x, y) : null;
    if (mark) return mark;
    return speck(x, y, 3) < 0.012 ? tones[0] : speck(x, y, 4) < 0.006 ? tones[2] : tones[1];
  });
  // the corners, a line of shade
  p.line(L, T, L, F, tones[0]);
  p.line(R, T, R, F, tones[0]);
  if (step === 0) {
    // peeling at the seams, a stain from an old leak
    for (const [x, y, w, h] of [[64, 40, 10, 8], [142, 86, 8, 10], [298, 34, 12, 7], [344, 108, 8, 9], [222, 122, 10, 7]]) {
      // the bare plaster where the paper has come away, torn at the edges
      fillPoly(p, [{ x, y: y + 1 }, { x: x + w * 0.4, y }, { x: x + w, y: y + 2 }, { x: x + w - 1, y: y + h * 0.7 }, { x: x + w * 0.6, y: y + h }, { x: x + 1, y: y + h * 0.8 }], (xx, yy) => (speck(xx, yy, 9) < 0.15 ? "plaster3" : "plaster4"));
      // the paper curling away from it at the top corner
      p.hline(x + w - 2, x + w + 1, y + 1, "plaster1");
      p.vline(x + w + 1, y + 2, y + 4, "plaster0");
      p.set(x + w, y + 2, "plaster2");
    }
    // a stain from an old leak, under the ceiling
    fillPoly(p, [{ x: 306, y: T }, { x: 316, y: T }, { x: 318, y: 52 }, { x: 311, y: 64 }, { x: 303, y: 50 }], (x, y) => (speck(x, y, 10) < 0.5 ? "plaster1" : null));
  } else if (step === 1) {
    for (let i = 0; i < 14; i += 1) {
      const cx = L + 10 + rand() * (R - L - 20);
      const cy = T + 8 + rand() * (F - T - 24);
      p.ellipse(cx, cy, 6 + rand() * 12, 3 + rand() * 6, (x, y) => (bayer(x, y) < 0.35 ? "plaster3" : null));
    }
    p.line(105, 35, 110, 52, "plaster1");
    p.line(110, 52, 107, 60, "plaster1");
    p.line(252, 130, 248, 122, "plaster1");
  }
  // skirting
  const trim: Tones = step === 0 ? ["plaster0", "plaster1", "plaster2"] : ["cream0", "cream1", "cream2"];
  for (let y = F - 5; y < F; y += 1) p.hline(Math.ceil(L), Math.floor(R), y, y === F - 5 ? trim[2] : y === F - 1 ? trim[0] : trim[1]);
  fillPoly(p, [{ x: 0, y: H - 10 }, { x: L, y: F - 5 }, { x: L, y: F }, { x: 0, y: H }], () => trim[0]);
  fillPoly(p, [{ x: W, y: H - 10 }, { x: R, y: F - 5 }, { x: R, y: F }, { x: W, y: H }], () => trim[0]);
}

function floor(p: Pix, v: RoomView, look: FloorLook) {
  const step = v.steps.floor;
  const kitchen = v.room === "kitchen";
  const finish = step >= 2 ? look : null;
  const kind = finish ? finish.kind : kitchen ? "flags" : "boards";
  const tone = finish
    ? finish
    : step === 0
      ? kitchen
        ? { a: "stone2", b: "stone1", line: "stone0" }
        : { a: "stone3", b: "stone2", line: "stone1" }
      : kitchen
        ? { a: "stone3", b: "stone2", line: "stone1" }
        : v.room === "bedroom"
          ? { a: "wood4", b: "wood3", line: "wood2" }
          : { a: "wood3", b: "wood2", line: "wood1" };
  const rand = rng(17);
  const missing = new Set(step === 0 && !kitchen ? [3, 9, 14] : []);
  const fresh = new Set(step === 1 && !kitchen ? [3, 9, 14] : []);
  const boards = 30;
  for (let y = Math.ceil(F); y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const q = floorUV(x + 0.5, y + 0.5);
      if (!q) continue;
      let c: ColorName;
      if (kind === "boards") {
        const b = Math.floor(q.u * boards);
        const left = floorUV(x - 0.5, y + 0.5);
        const seam = left && Math.floor(left.u * boards) !== b;
        const runs = q.v * 2.2 + ((b * 37) % 10) / 10;
        const above = floorUV(x + 0.5, y - 0.5);
        const joint = above && Math.floor(above.v * 2.2 + ((b * 37) % 10) / 10) !== Math.floor(runs);
        c = (b * 7 + Math.floor(runs)) % 3 === 0 ? tone.b : tone.a;
        if (speck(x, y, 5) < 0.05) c = tone.b;
        if (fresh.has(b) && Math.floor(runs) % 2 === 0) c = v.room === "bedroom" ? "wood5" : "wood4";
        if (seam || joint) c = tone.line;
        if (missing.has(b) && Math.floor(runs) === 1) c = seam ? tone.line : "ink1";
      } else {
        // flags and tiles: rows deepen towards you, flags are uneven
        const cols = kind === "flags" ? 9 : kind === "tiles" ? 12 : 10;
        const rows = kind === "flags" ? 4 : kind === "tiles" ? 5 : 4;
        const ri = Math.floor(q.v * rows);
        const shift = kind === "flags" ? (ri % 2) * 0.5 : 0;
        const ci = Math.floor(q.u * cols + shift);
        const left = floorUV(x - 0.5, y + 0.5);
        const above = floorUV(x + 0.5, y - 0.5);
        const seam = (left && Math.floor(left.u * cols + shift) !== ci) || (above && Math.floor(above.v * rows) !== ri);
        if (kind === "chequer") c = (ci + ri) % 2 ? tone.b : tone.a;
        else c = (ci * 7 + ri * 3) % 5 === 0 ? tone.b : tone.a;
        if (seam) c = tone.line;
        if (step === 0 && kitchen && (ci * 5 + ri * 11) % 7 === 0) c = tone.b;
      }
      if (step === 0 && speck(x, y, 6) < 0.03) c = "stone4";
      void rand;
      p.set(x, y, c);
    }
  }
  if (step === 0 && kitchen) {
    // cracks across the old flags
    p.line(250, 170, 262, 190, "stone0");
    p.line(262, 190, 258, 205, "stone0");
    p.line(120, 200, 140, 196, "stone0");
  }
  // the floor meets the wall in a line of shade
  p.hline(Math.ceil(L), Math.floor(R), Math.ceil(F), tone.line);
}

/** Beams across the ceiling, from the front edge to the back wall. */
function beams(p: Pix, dusty: boolean, wood: Tones) {
  for (const bx of [300, 560, 820, 1080, 1320]) {
    const front = (800 + ((bx - 800) * 1600) / 1300) / 4;
    const back = bx / 4;
    fillPoly(p, [{ x: front - 7.5, y: 0 }, { x: front + 7.5, y: 0 }, { x: back + 4.5, y: T }, { x: back - 4.5, y: T }], (x, y) => {
      const mid = front + ((back - front) * y) / T;
      const c = x > mid + 1.5 ? wood[0] : x < mid - 2.5 ? wood[2] : wood[1];
      return dusty && speck(x, y, 7) < 0.12 ? "stone3" : c;
    });
  }
  if (dusty) cobweb(p, Math.ceil(L), Math.ceil(T), 14, 1);
}

function cobweb(p: Pix, x: number, y: number, size: number, dir: 1 | -1) {
  for (let i = 0; i < size; i += 1) {
    p.set(x + dir * i, y, "white2");
    p.set(x, y + i, "white2");
    if (i % 3 === 0) p.line(x + dir * i, y, x, y + i, "white1");
  }
}

/* ------------------------------------------------------------- the doors */

function door(p: Pix, x0: number, y0: number, x1: number, y1: number, restored: boolean, paint: readonly ColorName[], glazed: boolean) {
  // the frame
  p.rect(x0 - 2, y0 - 2, x1 - x0 + 5, y1 - y0 + 2, restored ? "cream1" : "plaster1");
  p.hline(x0 - 2, x1 + 2, y0 - 2, restored ? "cream2" : "plaster2");
  const planks = 5;
  const pw = (x1 - x0 + 1) / planks;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const k = Math.floor((x - x0) / pw);
      const edge = Math.floor((x - x0 + 1) / pw) !== k;
      let c: ColorName = restored ? (k % 2 ? paint[2] : paint[1]) : k % 2 ? "bark3" : "bark4";
      if (edge) c = restored ? paint[0] : "bark2";
      if (!restored && k === 3 && y > y0 + (y1 - y0) * 0.55 && y < y0 + (y1 - y0) * 0.8) c = "ink1";
      if (!restored && bayer(x, y) < 0.08) c = "stone2";
      p.set(x, y, c);
    }
  }
  if (glazed) {
    const gy1 = y0 + Math.round((y1 - y0) * 0.42);
    for (let y = y0 + 4; y < gy1; y += 1) for (let x = x0 + 4; x <= x1 - 4; x += 1) p.set(x, y, (x - x0) === Math.round((x1 - x0) / 2) || y === Math.round((y0 + 4 + gy1) / 2) ? (restored ? paint[3] : "bark4") : restored ? (y < y0 + 8 ? "glass2" : "glass1") : bayer(x, y) < 0.5 ? "stone3" : "glass0");
  }
  // ledges and the latch
  for (const fy of [y0 + Math.round((y1 - y0) * 0.25), y0 + Math.round((y1 - y0) * 0.75)]) p.hline(x0, x1, fy, restored ? paint[0] : "bark2");
  const ly = y0 + Math.round((y1 - y0) * 0.55);
  if (restored) {
    p.hline(x1 - 5, x1 - 2, ly, "gold3");
    p.set(x1 - 2, ly + 1, "gold2");
    for (const fy of [y0 + Math.round((y1 - y0) * 0.25), y0 + Math.round((y1 - y0) * 0.75)]) p.hline(x0, x0 + 6, fy, "ink2");
  } else {
    p.set(x1 - 3, ly, "stone2");
    cobweb(p, x0, y0, 6, 1);
  }
}

/* ----------------------------------------------------------- the windows */

/** The outside through a window: sky, the far hills and the meadow's edge, in the glass ramp's phase colours. */
function outside(x: number, y: number, top: number, bottom: number): ColorName {
  const t = (y - top) / Math.max(1, bottom - top);
  const hill = 0.62 + Math.sin(x * 0.09) * 0.06;
  if (t > hill + 0.18) return "far2";
  if (t > hill) return bayer(x, y) < 0.5 ? "far1" : "far0";
  if (t > 0.45) return bayer(x, y) < 0.4 ? "glass1" : "glass0";
  return t > 0.22 ? "glass1" : "glass2";
}

function casement(p: Pix, f: { x0: number; y0: number; x1: number; y1: number }, cols: number, rows: number, v: RoomView, glass: Glass, sill: (p: Pix) => void) {
  const restored = v.steps.window >= 1;
  const frame: ColorName = restored ? "cream1" : "plaster1";
  const open = v.windowOpen && restored;
  // the reveal and the frame
  p.rect(f.x0 - 3, f.y0 - 3, f.x1 - f.x0 + 7, f.y1 - f.y0 + 6, restored ? "cream0" : "plaster0");
  p.rect(f.x0 - 2, f.y0 - 2, f.x1 - f.x0 + 5, f.y1 - f.y0 + 4, frame);
  const cw = (f.x1 - f.x0) / cols;
  const rh = (f.y1 - f.y0) / rows;
  for (let y = f.y0; y <= f.y1; y += 1) {
    for (let x = f.x0; x <= f.x1; x += 1) {
      const ci = Math.floor((x - f.x0) / cw);
      const ri = Math.floor((y - f.y0) / rh);
      const mullion = !open && (Math.floor((x - f.x0 + 1) / cw) !== ci || Math.floor((y - f.y0 + 1) / rh) !== ri);
      if (mullion && x < f.x1 && y < f.y1) {
        p.set(x, y, frame);
        continue;
      }
      let c = outside(x, y, f.y0, f.y1);
      if (v.rain && (x * 7 + y * 3) % 23 === 0) c = "white1";
      if (!restored) {
        if (bayer(x, y) < 0.45) c = "stone3";
        if (ri === rows - 1) c = (x - f.x0) % 6 === 0 ? "bark2" : (x - f.x0) % 12 < 6 ? "bark3" : "bark4";
      } else if (glass === "leaded" && ((x + y) % 7 === 0 || (x - y + 700) % 7 === 0)) c = "stone2";
      else if (!open && glass !== "leaded") {
        const px0 = f.x0 + ci * cw;
        const py0 = f.y0 + ri * rh;
        const d0 = (x - px0) - (rh - (y - py0)) * 0.6;
        if (Math.abs(d0 - cw * 0.35) < 0.6 || Math.abs(d0 - cw * 0.5) < 0.6) c = "glass2";
      }
      p.set(x, y, c);
    }
  }
  if (restored && glass === "butterfly") butterflyGlass(p, Math.round((f.x0 + f.x1) / 2), Math.round(f.y0 + rh * 0.55));
  if (!restored) {
    p.line(f.x0 + 4, f.y0 + 2, f.x0 + 12, f.y0 + 14, "ink2");
    for (let i = 0; i < 10; i += 1) p.set(f.x0 - 2 + (i % 3), f.y0 + i * 2, i % 2 ? "leaf3" : "leaf2");
  }
  if (open) {
    // the leaves swung in, edge-on at the sides
    for (const x of [f.x0 - 1, f.x1 + 1]) p.vline(x, f.y0, f.y1, "cream2");
    p.vline(f.x0, f.y0, f.y1, "white1");
    p.vline(f.x1, f.y0, f.y1, "white1");
  }
  // the sill
  p.hline(f.x0 - 5, f.x1 + 5, f.y1 + 2, restored ? "cream2" : "plaster2");
  p.hline(f.x0 - 5, f.x1 + 5, f.y1 + 3, restored ? "cream0" : "plaster0");
  sill(p);
}

function butterflyGlass(p: Pix, cx: number, cy: number) {
  const wing: [number, number, ColorName][] = [
    [-1, -1, "blue3"], [-2, -2, "blue3"], [-3, -2, "blue2"], [-4, -1, "blue2"], [-3, -1, "blue3"], [-2, -1, "blue3"], [-2, 0, "blue2"],
    [-1, 1, "blue4"], [-2, 1, "blue4"], [-2, 2, "blue3"], [-3, 0, "blue1"],
  ];
  for (const [dx, dy, c] of wing) {
    p.set(cx + dx, cy + dy, c);
    p.set(cx - dx, cy + dy, c);
  }
  p.vline(cx, cy - 2, cy + 2, "ink1");
  p.set(cx - 3, cy - 1, "gold3");
  p.set(cx + 3, cy - 1, "gold3");
}

function geranium(p: Pix, x: number, y: number, petals: readonly ColorName[]) {
  p.rect(x - 2, y - 3, 5, 3, "brick2");
  p.hline(x - 3, x + 3, y - 4, "brick3");
  p.ellipse(x, y - 7, 3.5, 2.5, (xx, yy) => (bayer(xx, yy) < 0.5 ? "leaf3" : "leaf2"));
  for (const [dx, dy] of [[-2, -9], [1, -10], [2, -8], [-1, -11]]) {
    p.set(x + dx, y + dy, petals[1]);
    p.set(x + dx + 1, y + dy, petals[2]);
  }
}

/* --------------------------------------------------------- lamps and fire */

function paperLamp(p: Pix, x: number, y: number, hung: boolean, on: boolean) {
  p.vline(x, Math.ceil(T) - 1, y - 9, "ink2");
  const tone: Tones = !hung ? ["stone2", "stone3", "stone4"] : on ? ["lamp0", "lamp1", "lamp2"] : ["plaster3", "cream1", "cream2"];
  p.ellipse(x, y, 7, 8, (xx, yy, nx, ny) => {
    if (!hung && nx > 0.2 && ny > 0 && ny < 0.6) return null;
    if (Math.abs(ny) > 0.86) return "ink2";
    if (Math.round(yy - y) % 4 === 0) return tone[0];
    return nx < -0.3 && ny < 0 ? tone[2] : tone[1];
  });
  if (!hung) p.line(x + 3, y + 2, x + 7, y + 6, "stone2");
}

function enamelLamp(p: Pix, x: number, y: number, hung: boolean, on: boolean) {
  p.vline(x, Math.ceil(T) - 1, y - 5, "ink2");
  if (!hung) {
    p.set(x, y - 4, "ink2");
    p.set(x + 1, y - 3, "stone2");
    return;
  }
  for (let i = 0; i < 6; i += 1) {
    const half = 2 + i;
    p.hline(x - half, x + half, y - 5 + i, i === 5 ? "ink2" : i < 2 ? "white3" : "white2");
    p.set(x - half, y - 5 + i, "cream2");
  }
  p.hline(x - 2, x + 2, y + 1, on ? "lamp2" : "white1");
  p.set(x, y + 2, on ? "lamp2" : "white1");
}

/** Flames in a hearth, frame k of 4. */
function flamesArt(k: number, w: number): Art {
  return generated(w + 4, 16, { x: Math.floor(w / 2) + 2, y: 15 }, (p, fx, fy) => {
    for (let i = 0; i < w; i += 1) {
      const x = fx - Math.floor(w / 2) + i;
      const hgt = 3 + Math.round(4 * Math.abs(Math.sin(i * 1.7 + k * 1.3)) + (i % 3 === k % 3 ? 3 : 0));
      for (let j = 0; j < hgt; j += 1) {
        const t = j / hgt;
        p.set(x, fy - j, t < 0.3 ? "flame1" : t < 0.6 ? "flame2" : t < 0.85 ? "flame3" : "flame4");
      }
    }
  });
}

function logs(p: Pix, cx: number, y: number, w: number) {
  for (const [dy, dx0, dx1] of [[0, -w / 2, w / 2], [-2, -w / 2 + 2, w / 2 - 3]]) {
    p.hline(Math.round(cx + dx0), Math.round(cx + dx1), y + dy, "bark3");
    p.hline(Math.round(cx + dx0), Math.round(cx + dx1), y + dy - 1, "bark4");
    p.set(Math.round(cx + dx1), y + dy, "wood4");
  }
}

/* ------------------------------------------------------------------ rooms */

type RoomParts = { base: (p: Pix) => void; drawables: Drawable[]; lights: Light[] };

function living(v: RoomView, c: ReturnType<typeof looks>): RoomParts {
  const s = v.steps;
  const drawables: Drawable[] = [];
  const lights: Light[] = [];
  const base = (p: Pix) => {
    beams(p, s.details === 0, ["wood1", "wood2", "wood3"]);
    if (s.details >= 1) {
      // dried flowers hung from the beams
      [[160, "lilac3"], [180, "butter2"], [200, "sage3"], [220, "rose3"], [240, "lilac3"]].forEach(([x, col], i) => {
        const xn = Number(x);
        const len = 10 + (i % 2) * 2;
        p.vline(xn, 0, len, "bark3");
        for (const dx of [-2, 0, 2]) p.set(xn + dx, len + 2, String(col));
        p.set(xn, len + 1, "wood2");
      });
    }
    door(p, a(204), a(322), a(318), F, s.door >= 1, ["sage0", "sage1", "sage2", "sage3"], false);
    hearth(p, s.fixtures);
    casement(p, { x0: a(1036), y0: a(172), x1: a(1316), y1: a(462) }, 3, 2, v, c.glass, (q) => {
      geranium(q, a(1100), a(462) + 1, ["rose1", "wine3", "rose3"]);
      geranium(q, a(1250), a(462) + 1, ["rose2", "rose3", "rose4"]);
    });
    paperLamp(p, a(945), a(280), s.lighting >= 1, v.lampOn && s.lighting >= 1);
  };
  if (s.fixtures >= 2 && v.burning) {
    const arts = [0, 1, 2, 3].map((k) => flamesArt(k, 15));
    drawables.push({ id: "fire", layer: "backdrop", x: a(748), y: a(592), art: arts[0], animation: { arts, durations: [140, 140, 140, 140] } });
    lights.push({ x: a(748), y: a(560), radius: 105, strength: 0.9 });
  }
  if (s.lighting >= 1 && v.lampOn) lights.push({ x: a(945), y: a(290), radius: 95, strength: 0.85 });
  if (s.furniture < 2) {
    drawables.push({ id: "fixed-bookshelf", layer: "objects", x: a(441), y: a(592), art: oldBookshelf(s.furniture) });
    drawables.push({ id: "fixed-armchair", layer: "objects", x: a(390), y: a(856), art: oldArmchair(s.furniture, c.textile) });
  }
  return { base, drawables, lights };
}

function hearth(p: Pix, step: number) {
  const brick: Tones = step === 0 ? ["stone1", "stone2", "plaster1"] : ["brick1", "brick2", "brick3"];
  // the chimney breast up to the ceiling, a little proud of the wall
  for (let y = Math.ceil(T); y < a(420); y += 1) {
    for (let x = a(636); x <= a(860); x += 1) {
      const i = p.get(x, y);
      // the breast in the wall's own tones, a step deeper, with a lit edge and a shaded one
      if (x === a(636)) lighter(p, x, y);
      else if (x >= a(856)) p.set(x, y, step === 0 ? "plaster0" : "plaster1");
      else if (i && speck(x, y, 8) < 0.6) darker(p, x, y);
    }
  }
  // the surround, brick by brick
  for (let y = a(420); y < F; y += 1) {
    for (let x = a(622); x <= a(874); x += 1) {
      const row = Math.floor((y - a(420)) / 3);
      const joint = (y - a(420)) % 3 === 2 || (x + (row % 2) * 4) % 8 === 0;
      p.set(x, y, joint ? brick[0] : (x + row) % 5 === 0 ? brick[2] : brick[1]);
    }
  }
  // the opening, arched
  for (let x = a(682); x <= a(814); x += 1) {
    const u = (x - a(748)) / (a(814) - a(748));
    const top = Math.round(a(500) - (1 - u * u) * 10);
    p.vline(x, top, F - 1, step === 0 ? "ink2" : "ink0");
    p.set(x, top, brick[0]);
  }
  // the hearthstone
  fillPoly(p, [{ x: a(600), y: F }, { x: a(896), y: F }, { x: a(912), y: a(624) }, { x: a(584), y: a(624) }], (x, y) => (y === a(600) ? "stone4" : bayer(x, y) < 0.2 ? "stone2" : "stone3"));
  if (step === 0) {
    // soot, a fallen nest, rubble, the mantel split and askew
    for (let y = a(460); y < a(490); y += 1) for (let x = a(700); x <= a(796); x += 1) if (bayer(x, y) < 0.5 - (y - a(460)) * 0.06) p.set(x, y, "ink2");
    p.hline(a(716), a(780), a(596), "bark4");
    p.hline(a(720), a(776), a(593), "bark3");
    for (const [x, y] of [[a(640), a(600)], [a(856), a(604)], [a(610), a(606)]]) p.rect(x, y, 3, 2, "stone1");
    p.line(a(606), a(404), a(886), a(414), "bark3");
    p.line(a(606), a(405), a(886), a(415), "bark2");
    p.line(a(606), a(406), a(886), a(416), "bark2");
    p.set(a(744), a(410), "ink1");
    cobweb(p, a(682), a(500), 7, 1);
  } else {
    // the mantel: a shelf for small things (world_rooms.grid)
    p.hline(a(600), a(896), a(402), "wood4");
    p.hline(a(600), a(896), a(403), "wood3");
    p.hline(a(600), a(896), a(404), "wood3");
    p.hline(a(600), a(896), a(405), "wood1");
    p.rect(a(600), a(406), a(896) - a(600) + 1, 1, "ink2");
    if (step === 1) {
      p.ellipse(a(748), a(598), 9, 1.5, (x, y) => (bayer(x, y) < 0.5 ? "stone3" : "stone4"));
    } else {
      logs(p, a(748), a(596), 18);
      p.hline(a(704), a(792), a(598), "ink1");
      p.set(a(712), a(596), "ink1");
      p.set(a(784), a(596), "ink1");
      p.hline(a(672), a(824), a(616), "gold3");
      p.hline(a(672), a(824), a(617), "gold2");
      // a basket of logs beside it
      fillPoly(p, [{ x: a(846), y: a(566) }, { x: a(886), y: a(566) }, { x: a(892), y: F }, { x: a(840), y: F }], (x, y) => ((x + y) % 3 === 0 ? "wood2" : "wood3"));
      logs(p, a(866), a(568), 9);
    }
  }
}

function oldBookshelf(step: number): Art {
  return generated(44, 78, { x: 21, y: 76 }, (p, fx, fy) => {
    const l = fx - 20;
    const r = fx + 20;
    const t = fy - 73;
    if (step === 0) {
      dustSheet(p, l, t, r, fy, 3, SHEET_TALL);
      outline(p);
      return;
    }
    for (let y = t; y < fy; y += 1) for (let x = l; x <= r; x += 1) p.set(x, y, x === l ? "wood3" : x === r ? "wood1" : "wood2");
    for (let i = 0; i < 4; i += 1) {
      const y0 = t + 3 + i * 17;
      p.rect(l + 3, y0, r - l - 5, 15, "wood0");
      const r0 = rng(i + 3);
      let x = l + 4;
      while (x < r - 6) {
        if (r0() < 0.4) {
          x += 3;
          continue;
        }
        const h = 9 + Math.floor(r0() * 4);
        p.vline(x, y0 + 15 - h, y0 + 14, ["wine3", "sage2", "gold3", "blue2", "brick2"][Math.floor(r0() * 5)]);
        p.vline(x + 1, y0 + 15 - h, y0 + 14, ["wine2", "sage1", "gold2", "blue1", "brick1"][Math.floor(r0() * 5)]);
        x += 2;
      }
      p.hline(l + 2, r - 2, y0 + 15, "wood1");
    }
    cobweb(p, r - 3, t + 3, 6, -1);
    outline(p);
  });
}

function oldArmchair(step: number, t: Textile): Art {
  if (step === 0) {
    return generated(86, 64, { x: 42, y: 62 }, (p, fx, fy) => {
      dustSheet(p, fx - 38, fy - 58, fx + 38, fy, 9, SHEET_CHAIR);
      outline(p);
    });
  }
  // the wing chair, worn: faded linen, a split in the back, a patch; restored, it is a furnishing
  const worn = { A: ["plaster0", "plaster1", "plaster2", "plaster3"] as const, B: ["wood0", "wood1", "wood2", "wood3"] as const };
  const { art } = pieceArt("armchair-wingback", { W: 76, H: 58 }, worn, { on: false, flowers: [], tea: false, places: [], playing: false, note: null });
  const { pix, anchor } = art;
  const cx = anchor.x;
  const top = anchor.y - 58;
  pix.line(cx - 8, top + 8, cx - 6, top + 18, "plaster0");
  pix.ellipse(cx - 6, top + 13, 2.5, 1.5, "cream2");
  pix.rect(cx + 10, top + 20, 6, 5, "wood4");
  pix.hline(cx + 10, cx + 15, top + 20, "wood5");
  void t;
  return art;
}

/**
 * A dust sheet thrown over something: it follows the shape beneath (its top
 * at `profile(u)` of the height, u across), falls in folds and lifts a little
 * at the hem. Linen, not white: it belongs to the room.
 */
function dustSheet(p: Pix, l: number, t: number, r: number, b: number, seed: number, profile: (u: number) => number = () => 0.04) {
  const rand = rng(seed);
  const folds = new Set(Array.from({ length: 3 + Math.round((r - l) / 14) }, () => Math.round(l + 3 + rand() * (r - l - 6))));
  for (let x = l - 1; x <= r + 1; x += 1) {
    const u = Math.min(1, Math.max(0, (x - l) / (r - l)));
    const top = Math.round(t + profile(u) * (b - t));
    const flare = x < l || x > r;
    const hem = b - (speck(x, 0, seed) < 0.3 ? 1 : 0);
    for (let y = flare ? b - 4 : top; y <= hem; y += 1) {
      let c: ColorName = "cream1";
      if (y === top && !flare) c = "cream2";
      else if (x <= l + 1) c = "cream2";
      else if (x >= r - 2 || flare) c = "cream0";
      if (folds.has(x) && y > top + 2) c = "plaster3";
      if (folds.has(x - 1) && y > top + 3 && x < r - 2) c = "cream2";
      if (speck(x, y, seed) < 0.025) c = "plaster3";
      p.set(x, y, c);
    }
  }
}

/** A sheet's shapes: a tall case with rounded shoulders; an armchair's back between its arms. */
const SHEET_TALL = (u: number) => 0.02 + Math.max(0, Math.abs(u - 0.5) - 0.42) * 1.6;
const SHEET_CHAIR = (u: number) => {
  const back = 0.04 + Math.pow((u - 0.5) / 0.3, 2) * 0.55;
  const edge = Math.min(u, 1 - u);
  const arm = 0.4 + (edge < 0.1 ? (0.1 - edge) * 2 : 0);
  return Math.min(back, arm);
};

function kitchen(v: RoomView, c: ReturnType<typeof looks>): RoomParts {
  const s = v.steps;
  const drawables: Drawable[] = [];
  const lights: Light[] = [];
  const lit = s.fixtures >= 2;
  const base = (p: Pix) => {
    door(p, a(204), a(322), a(318), F, s.door >= 1, ["gold1", "gold2", "gold3", "gold4"], true);
    worktop(p, s.walls);
    range(p, s.fixtures, lit);
    casement(p, { x0: a(1030), y0: a(186), x1: a(1220), y1: a(396) }, 2, 2, v, c.glass, (q) => geranium(q, a(1190), a(396) + 1, ["gold1", "butter2", "butter3"]));
    sink(p, s.window >= 1, c.textile);
    if (s.details === 0) plateShelves(p);
    enamelLamp(p, a(854), a(300), s.lighting >= 1, v.lampOn && s.lighting >= 1);
  };
  if (lit) {
    const arts = [0, 1, 2, 3].map((k) => flamesArt(k, 9));
    drawables.push({ id: "range-fire", layer: "backdrop", x: a(515), y: a(576), art: arts[0], animation: { arts, durations: [160, 160, 160, 160] } });
    lights.push({ x: a(515), y: a(540), radius: 55, strength: 0.6 });
    if (v.kettle) {
      const arts = [0, 1, 2].map((k) => generated(9, 14, { x: 3, y: 13 }, (q, fx, fy) => {
        for (let i = 0; i < 4; i += 1) q.set(fx + ((i + k) % 2) + (i > 1 ? 1 : 0), fy - i * 3 - k, i < 2 ? "white3" : "white2");
      }));
      drawables.push({ id: "kettle-steam", layer: "effects", x: a(514), y: a(366), art: arts[0], animation: { arts, durations: [260, 260, 260] } });
    }
  }
  if (s.lighting >= 1 && v.lampOn) lights.push({ x: a(854), y: a(330), radius: 100, strength: 0.85 });
  if (s.furniture === 0) drawables.push({ id: "fixed-table", layer: "objects", x: a(800), y: a(862), art: oldTable() });
  return { base, drawables, lights };
}

function worktop(p: Pix, step: number) {
  const tile: Tones = step === 0 ? ["stone2", "stone3", "stone4"] : step === 1 ? ["plaster3", "cream0", "cream1"] : ["white2", "cream1", "cream2"];
  for (let y = a(404); y < a(500); y += 1) {
    for (let x = a(700); x <= a(900); x += 1) {
      const seam = (x - a(700)) % 6 === 0 || (y - a(404)) % 6 === 0;
      let col: ColorName = seam ? tile[0] : (x + y) % 11 === 0 ? tile[2] : tile[1];
      if (step === 0 && ((x >> 2) * 7 + (y >> 2) * 3) % 13 === 0) col = "plaster1";
      p.set(x, y, col);
    }
  }
  p.hline(a(694), a(906), a(500), "wood4");
  p.rect(a(694), a(501), a(906) - a(694) + 1, 3, "wood3");
  p.hline(a(694), a(906), a(504), "wood1");
  for (let y = a(516); y < F; y += 1) for (let x = a(702); x <= a(898); x += 1) p.set(x, y, step === 0 ? (x === a(800) ? "stone1" : "stone2") : x === a(800) || x === a(702) ? "sage1" : x === a(898) ? "sage1" : "sage3");
  p.set(a(790), a(556), "gold3");
  p.set(a(810), a(556), "gold3");
}

function range(p: Pix, step: number, lit: boolean) {
  const iron: Tones = step === 0 ? ["soil1", "soil2", "bark4"] : ["ink0", "ink1", "ink2"];
  // the flue to the ceiling
  p.rect(a(496), Math.ceil(T), a(534) - a(496), a(380) - Math.ceil(T), iron[1]);
  p.vline(a(496), Math.ceil(T), a(380), iron[2]);
  p.rect(a(490), a(380), a(540) - a(490), 4, iron[0]);
  // the body
  for (let y = a(396); y < F; y += 1) for (let x = a(410); x <= a(620); x += 1) p.set(x, y, y < a(410) ? iron[2] : x === a(410) ? iron[2] : x === a(620) ? iron[0] : iron[1]);
  for (const x0 of [a(428), a(522)]) {
    p.rect(x0, a(430), a(80), a(70), iron[0]);
    p.hline(x0, x0 + a(80) - 1, a(430), iron[2]);
  }
  p.rect(a(428), a(516), a(602) - a(428), a(64), lit ? "flame1" : iron[0]);
  for (let x = a(432); x < a(598); x += 3) p.vline(x, a(518), a(576), iron[0]);
  const brass = step === 0 ? "soil3" : "gold3";
  for (const x of [a(468), a(560)]) p.set(x, a(465), brass);
  p.hline(a(440), a(590), a(548), brass);
  p.hline(a(404), a(626), F - 1, iron[0]);
  if (step === 0) {
    for (let i = 0; i < 40; i += 1) {
      const x = a(410) + ((i * 37) % (a(620) - a(410)));
      const y = a(400) + ((i * 53) % (F - a(400)));
      p.set(x, y, "brick2");
    }
    cobweb(p, a(410), a(396), 6, 1);
  } else {
    // the kettle on the hob
    const copper = step >= 2 ? (["gold0", "brick2", "brick3", "gold3"] as const) : (["stone0", "stone1", "stone2", "stone3"] as const);
    p.ellipse(a(468), a(388), 6, 4, (x, y, nx, ny) => (ny > 0.7 ? null : nx < -0.2 && ny < 0 ? copper[3] : nx > 0.4 ? copper[1] : copper[2]));
    p.line(a(496), a(386), a(512), a(374), copper[2]);
    p.hline(a(460), a(476), a(378), "ink1");
  }
}

function sink(p: Pix, restored: boolean, t: Textile) {
  p.rect(a(1016), a(410), a(1234) - a(1016), 4, restored ? "cream1" : "plaster1");
  p.hline(a(1016), a(1234), a(410), restored ? "cream2" : "plaster2");
  for (let y = a(426); y < a(482); y += 1) p.hline(a(1044), a(1204), y, y === a(426) ? "white1" : restored ? "white3" : "plaster2");
  p.hline(a(1048), a(1200), a(428), restored ? "white1" : "plaster1");
  p.vline(a(1124), a(388), a(410), restored ? "gold3" : "soil3");
  p.hline(a(1124), a(1140), a(388), restored ? "gold3" : "soil3");
  // the cupboard under it: a curtain skirt in the room's textile once restored
  for (let y = a(482); y < F; y += 1) {
    for (let x = a(1024); x <= a(1226); x += 1) {
      if (!restored) p.set(x, y, x === a(1124) ? "plaster0" : bayer(x, y) < 0.2 ? "plaster1" : "plaster2");
      else p.set(x, y, (x - a(1024)) % 6 === 5 ? t.shade : textileAt(t, x, y));
    }
  }
  if (!restored) p.line(a(1034), a(560), a(1074), F - 1, "plaster0");
}

function plateShelves(p: Pix) {
  p.rect(a(1290), a(262), a(140), 2, "wood3");
  p.line(a(1290), a(360), a(1430), a(372), "wood3");
  p.line(a(1290), a(361), a(1430), a(373), "wood1");
  p.disc(a(1330), a(254), 3, "white2");
  p.disc(a(1360), a(254), 3, "white2");
  p.line(a(1320), a(352), a(1340), a(362), "white1");
}

function oldTable(): Art {
  return generated(110, 46, { x: 40, y: 42 }, (p, fx, fy) => {
    const l = fx - 40;
    const r = fx + 35;
    const top = fy - 40;
    p.rect(l, top, r - l, 4, "wood3");
    p.hline(l, r - 1, top, "wood4");
    p.hline(l, r - 1, top + 4, "wood1");
    for (const x of [l + 3, r - 4]) p.vline(x, top + 5, fy, "wood1");
    // the bench, a leg gone
    p.rect(l + 12, fy - 18, 50, 3, "wood2");
    p.vline(l + 14, fy - 15, fy - 3, "wood1");
    p.line(l + 62, fy - 15, l + 60, fy - 3, "wood1");
    // a broken chair beside it, one fallen
    p.line(r + 8, fy - 18, r + 26, fy - 18, "wood2");
    p.line(r + 10, fy - 17, r + 8, fy, "wood1");
    p.line(r + 25, fy - 17, r + 28, fy, "wood1");
    p.line(l - 2, fy - 2, l + 10, fy - 24, "wood2");
    outline(p);
  });
}

function bedroom(v: RoomView, c: ReturnType<typeof looks>): RoomParts {
  const s = v.steps;
  const drawables: Drawable[] = [];
  const lights: Light[] = [];
  const base = (p: Pix) => {
    // the purlins and, restored, paper stars hung from them
    const wood: Tones = s.details === 0 ? ["stone1", "stone2", "stone3"] : ["wood1", "wood2", "wood3"];
    fillPoly(p, [{ x: 470 / 4, y: 74 / 4 }, { x: 1130 / 4, y: 74 / 4 }, { x: 1180 / 4, y: T }, { x: 420 / 4, y: T }], (x, y) => (y < 20 ? wood[2] : wood[1]));
    p.hline(105, 295, Math.ceil(T), wood[0]);
    if (s.details === 0) {
      cobweb(p, 118, 25, 12, 1);
      cobweb(p, 282, 25, 12, -1);
    } else {
      for (const [x, len, col] of [[130, 12, "gold3"], [160, 20, "cream2"], [240, 16, "gold4"], [268, 9, "cream2"]] as const) {
        p.vline(x, 25, 25 + len, "stone3");
        for (const [dx, dy] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1], [-1, 1], [1, 1]]) p.set(x + dx, 27 + len + dy, col);
      }
    }
    door(p, a(212), a(352), a(312), F, s.door >= 1, ["lilac0", "lilac1", "lilac2", "lilac3"], false);
    roundWindow(p, v, c.glass);
    wardrobe(p, s.fixtures);
    bedside(p, s.lighting >= 1, v.lampOn && s.lighting >= 1);
  };
  if (s.lighting >= 1 && v.lampOn) lights.push({ x: a(1078), y: a(450), radius: 85, strength: 0.85 });
  if (s.furniture === 0) drawables.push({ id: "fixed-bed", layer: "objects", x: a(800), y: a(846), art: oldBed() });
  return { base, drawables, lights };
}

function roundWindow(p: Pix, v: RoomView, glass: Glass) {
  const restored = v.steps.window >= 1;
  const cx = 200;
  const cy = Math.round(230 / 4);
  const r = 24;
  const open = v.windowOpen && restored;
  p.disc(cx, cy, r + 2, restored ? "cream0" : "plaster0");
  p.disc(cx, cy, r, restored ? "cream1" : "plaster1");
  const inner = r - 3;
  for (let y = cy - inner; y <= cy + inner; y += 1) {
    for (let x = cx - inner; x <= cx + inner; x += 1) {
      if (Math.hypot(x - cx, y - cy) > inner) continue;
      let c = outside(x, y, cy - inner, cy + inner);
      if (v.rain && (x * 7 + y * 3) % 23 === 0) c = "white1";
      if (!restored && bayer(x, y) < 0.5) c = "stone3";
      else if (restored && glass === "leaded" && ((x + y) % 7 === 0 || (x - y + 700) % 7 === 0)) c = "stone2";
      if (!open && (x === cx || y === cy)) c = restored ? "cream1" : "plaster1";
      p.set(x, y, c);
    }
  }
  if (open) {
    // the window turned on its pivot: the frame edge-on down the middle
    p.vline(cx, cy - inner, cy + inner, "cream2");
    p.vline(cx + 1, cy - inner + 2, cy + inner - 2, "white2");
  }
  if (restored && glass === "butterfly") butterflyGlass(p, cx, cy + 2);
  if (!restored) {
    for (let i = 0; i < 9; i += 1) p.set(cx - r + 2 + (i % 2), cy - r + 6 + i * 2, i % 2 ? "leaf3" : "leaf2");
    for (let i = 0; i < 6; i += 1) p.set(cx + r - 3 - (i % 2), cy - 6 + i * 2, "leaf3");
    cobweb(p, cx + 8, cy + 2, 6, -1);
  }
}

function wardrobe(p: Pix, step: number) {
  const l = a(360);
  const r = a(560);
  const b = F;
  if (step === 0) {
    dustSheet(p, a(356), a(286), a(564), b, 11, SHEET_TALL);
    p.rect(a(548), a(556), a(50), a(44), "plaster1");
    p.hline(a(548), a(598), a(556), "plaster2");
    return;
  }
  for (let x = l; x <= r; x += 1) {
    const u = (x - (l + r) / 2) / ((r - l) / 2);
    const top = Math.round(a(272) + 7 + u * u * 7);
    p.vline(x, top, b - 1, x === l ? "wood4" : x > r - 10 ? "wood2" : "wood3");
    p.set(x, top, "wood4");
  }
  for (const x0 of [a(378), a(466)]) {
    p.rect(x0, a(318), a(76), a(226), "wood2");
    p.hline(x0, x0 + a(76) - 1, a(318), "wood1");
    p.vline(x0 + a(76) - 1, a(318), a(318) + a(226) - 1, "wood4");
  }
  p.rect(a(378), a(556), a(164), a(34), "wood2");
  p.set(a(448), a(432), "gold3");
  p.set(a(472), a(432), "gold3");
  p.set(a(460), a(573), "gold3");
  // on top: a hat box and a rolled quilt
  p.rect(a(470), a(280), a(60), 4, "gold3");
  p.hline(a(470), a(530), a(280), "gold4");
  p.ellipse(a(426), a(290), 7, 2.5, (x, y) => (bayer(x, y) < 0.5 ? "lilac2" : "lilac3"));
}

function bedside(p: Pix, lit: boolean, on: boolean) {
  p.rect(a(1042), a(500), a(100), F - a(500), "wood3");
  p.rect(a(1036), a(494), a(112), 3, "wood4");
  p.hline(a(1036), a(1148), a(497), "wood2");
  p.rect(a(1052), a(518), a(80), a(30), "wood2");
  p.set(a(1092), a(533), "gold3");
  p.vline(a(1142), a(500), F - 1, "wood1");
  if (lit) {
    p.rect(a(1084), a(480), 4, 3, "gold3");
    p.vline(a(1090), a(452), a(480), "gold2");
    for (let i = 0; i < 10; i += 1) {
      const half = 5 + Math.round(i * 0.5);
      p.hline(a(1092) - half, a(1092) + half, a(410) + i, i === 9 ? (on ? "lamp0" : "plaster2") : on ? "lamp1" : "cream1");
      p.set(a(1092) - half, a(410) + i, on ? "lamp2" : "cream2");
    }
    p.rect(a(1112), a(482), a(30), 2, "blue2");
  } else {
    p.hline(a(1086), a(1098), a(492), "stone3");
    p.vline(a(1092), a(476), a(491), "cream2");
    p.set(a(1092), a(475), "ink2");
  }
}

function oldBed(): Art {
  return generated(112, 98, { x: 54, y: 94 }, (p, fx, fy) => {
    const l = fx - 46;
    const r = fx + 46;
    const head = fy - 92;
    const iron: Tones = ["stone0", "stone1", "stone2"];
    // the headboard against the wall: posts and bars
    for (const x of [l + 6, r - 6]) {
      p.vline(x, head, head + 34, iron[1]);
      p.set(x, head - 1, iron[2]);
    }
    p.hline(l + 6, r - 6, head + 4, iron[1]);
    p.hline(l + 6, r - 6, head + 14, iron[1]);
    for (let x = l + 12; x < r - 6; x += 7) p.vline(x, head + 5, head + 13, iron[0]);
    // the bare mattress, sagging and stained, on the frame
    fillPoly(p, [{ x: l + 7, y: head + 28 }, { x: r - 7, y: head + 28 }, { x: r + 1, y: fy - 14 }, { x: l - 1, y: fy - 14 }], (x, y) => {
      if (y <= head + 29) return "plaster3";
      if (speck(x, y, 12) < 0.04) return "plaster0";
      return (x - l) % 18 === 0 ? "plaster1" : "plaster2";
    });
    p.ellipse(fx - 18, head + 46, 7, 3, (x, y) => (speck(x, y, 13) < 0.6 ? "plaster0" : null));
    p.hline(l - 1, r + 1, fy - 13, "plaster1");
    p.hline(l - 1, r + 1, fy - 12, iron[1]);
    // the footboard, a rail gone
    for (const x of [l - 1, r + 1]) p.vline(x, fy - 24, fy, iron[1]);
    p.hline(l - 1, r + 1, fy - 24, iron[2]);
    p.line(l + 20, fy - 18, r - 30, fy - 16, iron[0]);
    outline(p);
  });
}

/* ----------------------------------------------------------------- pieces */

/** A drawable for each placed piece: rugs on the floor, wall pieces on the wall, the rest in the depth band. */
function pieceDrawables(v: RoomView, book: AssetBook): { drawables: Drawable[]; lights: Light[] } {
  const drawables: Drawable[] = [];
  const lights: Light[] = [];
  for (const piece of v.pieces) {
    const ramps = materialRamps(piece.type, piece.materials);
    const x = Math.round(piece.x / 4);
    const y = Math.round(piece.y / 4);
    if (piece.layer === "rug" && v.grid && piece.col != null && piece.row != null) {
      const g = v.grid.floor;
      const quad = [fp(piece.col / g.cols, piece.row / g.rows), fp((piece.col + piece.w) / g.cols, piece.row / g.rows), fp((piece.col + piece.w) / g.cols, (piece.row + piece.d) / g.rows), fp(piece.col / g.cols, (piece.row + piece.d) / g.rows)];
      const box = { x0: Math.floor(Math.min(...quad.map((q) => q.x))) - 1, y0: Math.floor(Math.min(...quad.map((q) => q.y))) - 1 };
      const w = Math.ceil(Math.max(...quad.map((q) => q.x))) - box.x0 + 2;
      const h = Math.ceil(Math.max(...quad.map((q) => q.y))) - box.y0 + 2;
      const art = generated(w, h, { x: Math.round(x - box.x0), y: Math.round(y - box.y0) }, (p) => {
        paintRug(p, piece.type, ramps, quad.map((q) => ({ x: q.x - box.x0, y: q.y - box.y0 })));
        if (piece.ghost) for (let yy = 0; yy < p.h; yy += 1) for (let xx = 0; xx < p.w; xx += 1) if ((xx + yy) % 2) p.set(xx, yy, 0);
      });
      drawables.push({ id: piece.id, layer: "groundDecor", x, y, art });
      continue;
    }
    if (piece.layer === "window") {
      const f = WINDOW_FRAMES[v.room];
      const frame = { x0: a(f.x0), y0: a(f.y0), x1: a(f.x1), y1: a(f.y1) };
      const art = generated(W, H, { x: 0, y: 0 }, (p) => paintCurtains(p, piece.type, ramps, frame, v.windowOpen));
      drawables.push({ id: piece.id, layer: "backdrop", x: 0, y: 0, z: 5, art });
      continue;
    }
    const drawn = book.get("furniture", piece.type) ?? null;
    const made = pieceArt(piece.type, piece.size, ramps, piece.life, { seed: piece.id.length + piece.type.length, ghost: piece.ghost });
    const still = drawn ? artOf(drawn) : made.art;
    const shift = (art: Art): Art => (piece.layer === "surface" ? { pix: art.pix, anchor: { x: art.anchor.x, y: art.anchor.y + (Math.round(piece.depthY / 4) - y) } } : art);
    const animation: Animation | undefined = made.frames && !drawn ? { arts: made.frames.map(shift), durations: made.frames.map(() => made.ms) } : undefined;
    const layer: Layer = piece.layer === "wall" ? "backdrop" : "objects";
    const footY = piece.layer === "surface" ? Math.round(piece.depthY / 4) : y;
    drawables.push({
      id: piece.id,
      layer,
      x,
      y: footY,
      z: piece.layer === "surface" ? 1 : 0,
      art: shift(still),
      animation,
      transform: piece.flipped ? "flipX" : undefined,
      shadow: piece.layer === "floor" ? { rx: Math.max(3, piece.size.W / 2 + 1), ry: Math.max(1, piece.size.W / 14), dy: 1, steps: FLOOR_SHADE } : undefined,
    });
    if (made.light) lights.push({ ...made.light, x: x + made.light.x, y: y + made.light.y });
  }
  return { drawables, lights };
}

/** Contact shadows on any floor: each tone one step down its ramp. */
const FLOOR_SHADE: Record<ColorName, ColorName> = Object.fromEntries(
  NAMES.flatMap((n) => {
    const m = /^([a-z]+)(\d)$/.exec(n);
    if (!m || Number(m[2]) === 0) return [];
    const prev = `${m[1]}${Number(m[2]) - 1}`;
    return idx(prev) ? [[n, prev]] : [];
  }),
);

/* ------------------------------------------------------------------ scene */

const ROOM_PARTS: Record<RoomId, (v: RoomView, c: ReturnType<typeof looks>) => RoomParts> = { living, kitchen, bedroom };

/** How much stronger a room's lights are drawn than their own strength says (see roomScene). */
const POOL = 1.6;

/** A room, as one scene: the shell and its fixtures in their steps, then every placed piece. */
export function roomScene(v: RoomView, book: AssetBook): SceneSpec {
  const c = looks(v);
  const attic = v.room === "bedroom";
  const parts = ROOM_PARTS[v.room](v, c);
  const pieces = pieceDrawables(v, book);
  const lights = [...parts.lights, ...pieces.lights].map((l) => ({
    ...l,
    radius: l.radius * (v.mood === "bright" ? 1.12 : v.mood === "cozy" ? 0.88 : 1),
    // Over the lifted room (the fill below), a light needs more to show as a pool of its own.
    strength: (l.strength ?? 1) * (v.mood === "cozy" ? 1.05 : 1) * POOL,
  }));
  // Light through the window onto the floor (by day and at evening; none in the rain): one step lighter, dithered.
  const win = WINDOW_FRAMES[v.room];
  const beam = v.steps.window >= 1 && !v.rain && v.phase !== "night" ? { x0: a(win.x0) + 6, x1: a(win.x1) - 6, slant: v.phase === "evening" ? 36 : 22, spread: v.windowOpen ? 1.25 : 1 } : null;
  const lit = lights.length > 0;
  return {
    w: W,
    h: H,
    base: (p) => {
      ceiling(p, attic, attic ? ["plaster2", "plaster3", "plaster4"] : ["plaster2", "plaster4", "cream0"]);
      walls(p, v, c.wall, attic);
      floor(p, v, c.floor);
      parts.base(p);
      if (beam) {
        const w = (beam.x1 - beam.x0) * beam.spread;
        fillPoly(p, [{ x: beam.x0, y: F + 1 }, { x: beam.x0 + w, y: F + 1 }, { x: beam.x0 - beam.slant + w * 1.15, y: F + 40 }, { x: beam.x0 - beam.slant, y: F + 40 }], (x, y) => {
          if (bayer(x, y) < 0.5 - (y - F) / 100) lighter(p, x, y);
          return null;
        });
      }
    },
    drawables: [...parts.drawables, ...pieces.drawables],
    lights,
    // After dark a lamplit room is warm throughout; unlit, the night palette keeps it readable.
    fill: v.phase === "day" || !lit ? undefined : { level: v.mood === "cozy" ? 1.05 : 1.25, kind: "warm" },
  };
}

