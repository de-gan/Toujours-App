/**
 * The whole picture, painted once for a screen's size and the tree's age:
 * the backdrop, the floor, what grows on it, and the tree. A pure function of
 * its view, so both partners always see the same tree.
 */
import { Pix, rng, type Mote, type Overlay } from "../pixel/pix";
import type { ComposedScene, Light } from "../pixel/scene";
import { drawBackdrop, drawFloor, drawGrowing, drawStones, growingThings, HORIZON } from "./ground";
import { heightAt, type GrowthConfig } from "./growth";
import type { Safe } from "./portrait";
import { drawTree, skeletonOf } from "./tree";

export type { Safe };

/** What every screen must show whole, in art pixels: the tree at any age, and the ground the controls sit on. */
export const SAFE = { half: 94, above: 250, below: 58 } as const;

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
};

export type TreePicture = Pick<ComposedScene, "base" | "overlays" | "motes" | "stars" | "moon"> & { foot: { x: number; y: number }; height: number };

export function treePicture({ w, h, growth, tree, safe }: TreeView): TreePicture {
  const foot = footIn(w, h, safe);
  const { p, height } = paintPlace(w, h, foot, growth, tree, true);
  const r = rng(3301);
  const stars = Array.from({ length: Math.round((w * h) / 1100) }, (): [number, number, number] => [Math.floor(r() * w), Math.floor(r() * r() * (foot.y + HORIZON - 24)), r() < 0.08 ? 2 : 1]);
  return { base: p, overlays: [], motes: fireflies(foot, tree?.cycles ?? 0), stars, moon: { x: foot.x + 80, y: Math.max(26, foot.y - 198) }, foot, height };
}

/** The place and all that grows in it; `standing` false leaves the tree itself out (its shadow stays). */
function paintPlace(w: number, h: number, foot: { x: number; y: number }, growth: GrowthConfig, tree: TreeView["tree"], standing: boolean) {
  const p = new Pix(w, h);
  const cycles = tree?.cycles ?? 0;
  const height = tree ? heightAt(growth, cycles) : 0;
  const lights: Light[] = [];

  drawBackdrop(p, foot.x, foot.y, cycles);
  drawFloor(p, foot.x, foot.y, cycles, height, tree?.damp ?? false);
  drawStones(p, foot.x, foot.y);
  const things = growingThings(cycles);
  const place = (list: typeof things) => {
    for (const t of list) {
      const light = drawGrowing(p, foot.x, foot.y, t, cycles);
      if (light) lights.push(light);
    }
  };
  place(things.filter((t) => t.y <= 1));
  if (tree && standing) lights.push(...drawTree(p, foot.x, foot.y, skeletonOf(tree.seed), growth, cycles));
  place(things.filter((t) => t.y > 1));
  for (const l of lights) p.glow(l.x, l.y, l.radius, l.strength ?? 1, l.kind ?? "warm", l.squash ?? 1);
  return { p, height };
}

/**
 * The tree stirring after its water: a few frames of its box in which only
 * the leaves and the limbs that carry them lean a pixel, the trunk and
 * everything behind it still.
 */
export function rustle(picture: TreePicture, view: TreeView): Overlay | null {
  if (!view.tree) return null;
  const { base, foot, height } = picture;
  const bare = paintPlace(base.w, base.h, foot, view.growth, view.tree, false).p;
  const half = Math.ceil(12 + height * 0.52);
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
  return Array.from({ length: 9 }, (_, i) => {
    const x = Math.round((r() - 0.5) * 150);
    const y = Math.round(-6 - r() * 90);
    const wander = (): [number, number] => [Math.round((r() - 0.5) * 26), Math.round((r() - 0.5) * 18)];
    const path: [number, number][] = [[0, 0], wander(), wander(), wander()];
    return { born: 10 + i * i * 4, mote: { x: foot.x + x, y: foot.y + y, path, duration: 13 + r() * 9, delay: -r() * 9, colour: i % 3 === 2 ? "wisp1" : "firefly0" } };
  }).filter((m) => m.born <= cycles).map((m) => m.mote);
}
