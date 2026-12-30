/**
 * The whole picture, painted once for a screen's size and the tree's age:
 * the backdrop, the floor, what grows on it, and the tree. A pure function of
 * its view, so both partners always see the same tree.
 */
import { Pix, rng, type Mote, type Overlay } from "../pixel/pix";
import type { ComposedScene, Light } from "../pixel/scene";
import { drawBackdrop, drawFloor, drawForeground, drawGrowing, drawStones, growingThings, HORIZON } from "./ground";
import { heightAt, type GrowthConfig } from "./growth";
import type { Safe } from "./portrait";
import { bankside, drawStream, type Water } from "./stream";
import { drawTree, skeletonOf, type TreeShape } from "./tree";

export type { Safe };

/** What every screen must show whole, in art pixels: the tree at any age, and the ground the controls sit on. */
export const SAFE = { half: 112, above: 204, below: 90 } as const;

/** The tree's foot in a w × h picture: centred, with most of any spare height given to the sky. */
export function footIn(w: number, h: number, safe: Safe = SAFE) {
  const spare = Math.max(0, h - safe.above - safe.below);
  return { x: Math.floor(w / 2), y: Math.round(h - safe.below - Math.floor(spare * 0.38)) };
}

/**
 * The largest whole number of device pixels per art pixel at which the safe
 * area fits; the picture then fills the frame, showing more of the place.
 */
export function fitTree(frameW: number, frameH: number, dpr: number, safe: Safe = SAFE) {
  const device = Math.max(1, Math.floor(Math.min((frameW * dpr) / (safe.half * 2), (frameH * dpr) / (safe.above + safe.below))));
  return { px: device / dpr, w: Math.ceil((frameW * dpr) / device), h: Math.ceil((frameH * dpr) / device) };
}

export type TreeView = {
  w: number;
  h: number;
  growth: GrowthConfig;
  /** Null: the place before anything is planted. */
  tree: { seed: number; cycles: number; damp: boolean } | null;
  safe?: Safe;
  /** Things standing around the tree, or hung on it. Nothing on the live page yet (the design demo's shop). */
  extras?: readonly Extra[];
};

/** What a thing hung on the tree is told: the tree as it is now, and which pixels are its own. */
export type OnTree = TreeShape & { isTree: (x: number, y: number) => boolean; /** The picture row the ground is on. */ ground: number };

export type Extra = {
  id: string;
  /** Its foot, from the tree's foot. */
  x: number;
  y: number;
  /** On the tree instead: its foot in picture pixels, or null while the tree has no place for it. */
  on?: (tree: OnTree) => { x: number; y: number } | null;
  /** Half the ground it takes: nothing wild grows there. */
  clear?: { rx: number; ry: number };
  /** Paints it with its foot at (x, y); returns the light it gives. */
  draw: (p: Pix, x: number, y: number, frame: number, tree: OnTree | null) => Light[] | void;
  /** It moves: `frames` drawings over `seconds`, all inside `box` (from its foot). */
  moves?: { frames: number; seconds: number; box: { x: number; y: number; w: number; h: number }; delay?: number };
  /** Small moving lights and wings, from its foot. */
  motes?: readonly Mote[];
};

export type TreePicture = Pick<ComposedScene, "base" | "overlays" | "motes" | "stars" | "moon"> & { foot: { x: number; y: number }; height: number };

export function treePicture({ w, h, growth, tree, safe, extras = [] }: TreeView): TreePicture {
  const foot = footIn(w, h, safe);
  const { p, height, moving, motes } = paintPlace(w, h, foot, growth, tree, true, extras);
  const r = rng(3301);
  const stars = Array.from({ length: Math.round((w * h) / 1100) }, (): [number, number, number] => [Math.floor(r() * w), Math.floor(r() * r() * (foot.y + HORIZON - 24)), r() < 0.08 ? 2 : 1]);
  return { base: p, overlays: moving, motes: [...fireflies(foot, tree?.cycles ?? 0), ...falling(foot, tree?.cycles ?? 0, height), ...motes], stars, moon: { x: foot.x + 88, y: Math.max(32, foot.y - 214) }, foot, height };
}

/** Something that moves, as it was painted: enough to paint its other frames under what stands before it. */
type Mover = { extra: Extra; x: number; y: number; at: { x: number; y: number; w: number; h: number }; behind: Pix; first: Pix; tree: OnTree | null };

/** The place and all that grows in it; `standing` false leaves the tree itself out (its shadow stays). */
function paintPlace(w: number, h: number, foot: { x: number; y: number }, growth: GrowthConfig, tree: TreeView["tree"], standing: boolean, extras: readonly Extra[] = []) {
  const p = new Pix(w, h);
  const cycles = tree?.cycles ?? 0;
  const height = tree ? heightAt(growth, cycles) : 0;
  const lights: Light[] = [];
  const movers: Mover[] = [];
  const motes: Mote[] = [];

  drawBackdrop(p, foot.x, foot.y, cycles);
  drawFloor(p, foot.x, foot.y, cycles, height, tree?.damp ?? false);
  const water = drawStream(p, foot.x, foot.y, cycles);
  drawStones(p, foot.x, foot.y);

  const put = (e: Extra, x: number, y: number, on: OnTree | null) => {
    for (const m of e.motes ?? []) motes.push({ ...m, x: m.x + x, y: m.y + y });
    if (!e.moves) return void lights.push(...(e.draw(p, x, y, 0, on) ?? []));
    const { box } = e.moves;
    const at = { x: Math.round(x + box.x), y: Math.round(y + box.y), w: box.w, h: box.h };
    const behind = p.crop(at.x, at.y, at.w, at.h);
    lights.push(...(e.draw(p, x, y, 0, on) ?? []));
    movers.push({ extra: e, x, y, at, behind, first: p.crop(at.x, at.y, at.w, at.h), tree: on });
  };
  const taken = (x: number, y: number) => extras.some((e) => e.clear && !e.on && Math.hypot((x - e.x) / e.clear.rx, (y - e.y) / e.clear.ry) < 1);
  // from the back to the front, what was placed among what grew
  const things = [
    ...growingThings(cycles).filter((t) => !taken(t.x, t.y)).map((t) => ({ y: t.y, paint: () => { const light = drawGrowing(p, foot.x, foot.y, t, cycles); if (light) lights.push(light); } })),
    ...bankside(cycles, taken).map((b) => ({ y: b.y, paint: () => b.paint(p, foot.x, foot.y) })),
    ...extras.filter((e) => !e.on).map((e) => ({ y: e.y, paint: () => put(e, foot.x + e.x, foot.y + e.y, null) })),
  ].sort((a, b) => a.y - b.y);
  const place = (list: typeof things) => list.forEach((t) => t.paint());
  place(things.filter((t) => t.y <= 1));
  if (tree && standing) {
    const hung = extras.filter((e) => e.on);
    const behind = hung.length ? p.c.slice() : null;
    const drawn = drawTree(p, foot.x, foot.y, skeletonOf(tree.seed), growth, cycles);
    lights.push(...drawn.lights);
    if (behind) {
      const after = p.c.slice();
      const on: OnTree = { ...drawn.shape, ground: foot.y, isTree: (x, y) => x >= 0 && y >= 0 && x < w && y < h && after[y * w + x] !== behind[y * w + x] };
      for (const e of hung) {
        const at = e.on!(on);
        if (at) put(e, at.x, at.y, on);
      }
    }
  }
  place(things.filter((t) => t.y > 1));
  drawForeground(p, foot.x, foot.y, cycles);
  for (const l of lights) p.glow(l.x, l.y, l.radius, l.strength ?? 1, l.kind ?? "warm", l.squash ?? 1);
  const moving = [...(water ? [ripples(p, water)] : []), ...movers.map((m) => frames(p, m))];
  return { p, height, moving, motes };
}

/** The water's other frames: only where it still shows, and only the pixels that change. */
function ripples(p: Pix, water: Water): Overlay {
  const out = water.frames.map((tones) => {
    const f = new Pix(water.w, water.h);
    for (let i = 0; i < tones.length; i += 1) {
      const o = water.y * p.w + i;
      if (tones[i] && p.c[o] === water.frames[0][i] && tones[i] !== p.c[o]) f.c[i] = tones[i];
    }
    f.lightFrom(p, water.x, water.y);
    return f;
  });
  return { id: "stream", x: water.x, y: water.y, frames: out, duration: 2.4 };
}

/** A moving thing's frames, each painted on what is behind it and under what is in front. */
function frames(p: Pix, { extra, x, y, at, behind, first, tree }: Mover): Overlay {
  const now = p.crop(at.x, at.y, at.w, at.h);
  // the tree as this small picture sees it
  const here: OnTree | null = tree && {
    ...tree,
    ground: tree.ground - at.y,
    isTree: (px, py) => tree.isTree(px + at.x, py + at.y),
    bough: (i, t) => {
      const b = tree.bough(i, t);
      return b && { ...b, x: b.x - at.x, y: b.y - at.y };
    },
  };
  const out = Array.from({ length: extra.moves!.frames }, (_, n) => {
    const f = behind.crop(0, 0, at.w, at.h);
    if (n) extra.draw(f, x - at.x, y - at.y, n, here);
    for (let i = 0; i < f.c.length; i += 1) {
      if (!n || now.c[i] !== first.c[i]) f.c[i] = now.c[i];
      f.light[i] = now.light[i];
      f.kind[i] = now.kind[i];
    }
    return f;
  });
  return { id: extra.id, x: at.x, y: at.y, frames: out, duration: extra.moves!.seconds, delay: extra.moves!.delay };
}

/**
 * The tree stirring after its water: a few frames of its box in which only
 * the leaves and the limbs that carry them lean a pixel, the trunk and
 * everything behind it still.
 */
export function rustle(picture: TreePicture, view: TreeView): Overlay | null {
  if (!view.tree) return null;
  const { base, foot, height } = picture;
  const bare = paintPlace(base.w, base.h, foot, view.growth, view.tree, false, view.extras).p;
  const half = Math.ceil(12 + height * 0.64);
  const x = Math.max(0, foot.x - half);
  const y = Math.max(0, Math.floor(foot.y - height * 1.12 - 10));
  const w = Math.min(base.w, foot.x + half) - x;
  const h = Math.max(1, foot.y - Math.floor(height * 0.34) - y);
  const frames = [0, 1, 2, 3].map((f) => {
    const out = base.crop(x, y, w, h);
    if (f === 0) return out;
    for (let j = 0; j < h; j += 1) {
      const lean = Math.round(Math.sin(j / 11 + f * 1.9) * 0.9);
      if (!lean) continue;
      for (let i = 0; i < w; i += 1) {
        const from = (y + j) * base.w + x + i - lean;
        const at = j * w + i;
        const here = (y + j) * base.w + x + i;
        const isTree = base.c[from] !== bare.c[from];
        if (isTree) out.c[at] = base.c[from];
        else if (base.c[here] !== bare.c[here]) out.c[at] = bare.c[here];
      }
    }
    return out;
  });
  return { id: "rustle", x, y, frames, duration: 0.72 };
}

/** Fireflies after dark: none at first, then one more every so often. */
function fireflies(foot: { x: number; y: number }, cycles: number): Mote[] {
  const r = rng(61);
  return Array.from({ length: 26 }, (_, i) => {
    const x = Math.round((r() - 0.5) * 230);
    const y = Math.round(66 - r() * 140);
    const wander = (): [number, number] => [Math.round((r() - 0.5) * 30), Math.round((r() - 0.5) * 20)];
    const path: [number, number][] = [[0, 0], wander(), wander(), wander()];
    return { born: 10 + i * i * 2.4, mote: { x: foot.x + x, y: foot.y + y, path, duration: 13 + r() * 9, delay: -r() * 9, colour: i % 3 === 2 ? "wisp1" : "firefly0" } };
  }).filter((m) => m.born <= cycles).map((m) => m.mote);
}

/** From an old crown, motes of its own light sink slowly to the ground, at any hour. */
function falling(foot: { x: number; y: number }, cycles: number, height: number): Mote[] {
  const r = rng(62);
  return Array.from({ length: 9 }, (_, i) => {
    const x = Math.round((r() - 0.5) * height * 0.9);
    const long = Math.round(height * (0.3 + r() * 0.12));
    const drift = Math.round((r() - 0.5) * 16);
    return { born: 260 + i * 130, mote: { x: foot.x + x, y: foot.y - long - 4, path: [[0, 0], [drift, Math.round(long * 0.5)], [Math.round(drift * 0.4), long]] as [number, number][], duration: 12 + r() * 8, delay: -r() * 18, colour: i % 3 ? "amber3" : "wisp1", phases: ["day", "evening", "night"] as Mote["phases"] } };
  }).filter((m) => m.born <= cycles).map((m) => m.mote);
}
