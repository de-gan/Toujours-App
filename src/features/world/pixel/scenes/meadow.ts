/**
 * The Meadow on the pixel-art foundation (docs/PIXEL_ART_STYLE_GUIDE.md §16).
 *
 * NOT IN PRODUCTION YET: /design/pixel demonstrates it. The live Meadow still
 * draws features/world/art/** until its migration phase is approved
 * (docs/our-little-world/pixel-art-migration.md, phase 1).
 *
 * The scene is built from the same data the live Meadow reads: the world's
 * plants (plot, slot, species, stage) and placed decorations (slot). A
 * WorldState fits MeadowView as it is, so the app hands over its snapshot
 * unchanged and never learns about pixels. It stands on the live geometry
 * (scene/meadow.ts) at one art pixel per four scene units, so every tap area,
 * panel and rule of the existing Meadow sits on this picture unchanged.
 *
 * Rendering only: what a plant looks like at a stage is decided here; which
 * stage it is at, what may be planted and where, is decided by the database.
 */
import { DECOR_SLOTS, PLACES, PLOTS, SCENE } from "../../scene/meadow";
import type { DecorId, PlotId, SlotId, SpeciesId } from "../../constants";
import { ART_H, ART_W, toArt, type Category, type Layer } from "../core";
import type { AssetBook } from "../registry";
import type { ColorName } from "../palette";
import {
  GRASS_SHADE, bed, bench, cloud, daisies, flagstones, hills, lavender, lawn, mushrooms, roseBush, shrub, sky, stone, tree, tulips, wateringCan, type TulipColour,
} from "../kit";
import { Pix, bayer, rng, type Mote } from "../pix";
import { animationOf, artOf, generated, type Animation, type Art, type Drawable, type SceneSpec, type Shadow } from "../scene";

/** What the Meadow needs from the world. A WorldState's own arrays fit as they are. */
export type MeadowView = {
  plants: readonly { plot_id: PlotId; slot: number; species_id: SpeciesId; stage: number }[];
  decorations: readonly { decor_id: DecorId; slot_id: SlotId | null }[];
  /** Creatures passing through, in art pixels (cosmetic: nothing is stored). */
  visitors?: readonly { id: string; x: number; y: number; flip?: boolean; pecking?: boolean }[];
};

/** The asset categories this scene draws from: load them before composing. */
export const MEADOW_CATEGORIES = ["decorations", "creatures", "plants", "flowers", "trees"] as const satisfies readonly Category[];

/** Drawable ids, so a page can put a tap target over what it shows. */
export const meadowIds = {
  plant: (plot: PlotId, slot: number) => `plant:${plot}:${slot}`,
  decoration: (slot: SlotId) => `decor:${slot}`,
  visitor: (i: number) => `visitor:${i}`,
};

const HORIZON = toArt(SCENE.horizon);
const BED_SHADE = { ...GRASS_SHADE, soil2: "soil0", soil3: "soil1" } as Record<ColorName, ColorName>;
const LAWN_SHADE = GRASS_SHADE as Record<ColorName, ColorName>;

/** Build the scene description; compose() paints it. */
export function meadowScene(view: MeadowView, assets: AssetBook): SceneSpec {
  const drawables: Drawable[] = [];
  const add = (d: Drawable) => drawables.push(d);

  scenery(add);

  for (const plant of view.plants) {
    const geo = PLOTS[plant.plot_id];
    const slot = geo?.slots[plant.slot];
    if (!slot) continue;
    const id = meadowIds.plant(plant.plot_id, plant.slot);
    const x = toArt(slot.cx);
    if (geo.kind === "pond") add(lotus(id, plant.species_id, plant.stage, x, toArt(slot.base) - 4));
    else add(plantAt(id, plant.species_id, plant.stage, x, toArt(slot.base) + (geo.kind === "orchard" ? 1 : 2), assets));
  }

  for (const d of view.decorations) {
    if (!d.slot_id) continue;
    const slot = DECOR_SLOTS[d.slot_id];
    add(decoration(meadowIds.decoration(d.slot_id), d.decor_id, toArt(slot.cx), toArt(slot.base), assets));
  }

  (view.visitors ?? []).forEach((v, i) => {
    const a = assets.get("creatures", v.id);
    if (!a) return;
    const art = artOf(a, { state: "idle" });
    const peck: Animation | undefined =
      v.pecking && a.states?.includes("peck")
        ? { arts: [art, artOf(a, { state: "peck" })], durations: [2600, 300], delay: -i * 0.7 }
        : undefined;
    add({
      id: meadowIds.visitor(i),
      layer: "creatures",
      x: v.x,
      y: v.y,
      art,
      animation: peck,
      transform: v.flip ? "flipX" : "none",
      shadow: { rx: 3, ry: 1, dx: 1, steps: LAWN_SHADE },
    });
  });

  return {
    w: ART_W,
    h: ART_H,
    base: ground,
    drawables,
    motes: FIREFLIES,
    stars: STARS,
    moon: { x: 236, y: 15 },
  };
}

/* ------------------------------------------------------------ the ground */

/** Sky, hills, lawn, hedge, paths and bed soil: painted straight into the picture. */
function ground(p: Pix) {
  sky(p, 0, HORIZON - 6);
  cloud(p, 120, 30, 46, 3);
  cloud(p, 262, 18, 34, 5);
  cloud(p, 330, 44, 26, 9);
  hills(p, HORIZON, 11);
  lawn(p, 0, HORIZON - 4, ART_W, ART_H, 21);
  for (let x = 96; x < 312; x += 9) p.clump(x, HORIZON - 2, 7, 4, ["leaf0", "leaf1", "leaf2", "leaf3"], x);
  p.hline(96, 312, HORIZON + 1, "grass1");
  flagstones(p, [[182, 230], [188, 206], [176, 188], [146, 174], [127, 156], [118, 140], [96, 124], [68, 119]], 12, 4);
  flagstones(p, [[186, 196], [214, 184], [240, 172], [258, 162]], 9, 7);
  for (const id of ["meadow-bed-4", "meadow-bed-1", "meadow-bed-2", "meadow-bed-3"] as const) {
    const g = PLOTS[id].ground;
    bed(p, toArt(g.x0), toArt(g.y0) - 1, toArt(g.x1), toArt(g.y1) + 1, toArt(g.x0));
  }
}

/* -------------------------------------------------------- the scenery */

/**
 * Art drawn in a box of the scene, with its foot at (footX, footY): kit
 * generators paint in scene coordinates, shifted by the box's corner.
 */
function local(x0: number, y0: number, w: number, h: number, footX: number, footY: number, draw: (p: Pix, ox: number, oy: number) => void): Art {
  return generated(w, h, { x: footX - x0, y: footY - y0 }, (p) => draw(p, x0, y0));
}

/** Things that are always there: the cottage, the oak, the pond, shrubs, the fence and the gate. */
function scenery(add: (d: Drawable) => void) {
  const c = PLACES.cottage;
  const cl = toArt(c.x0) + 6;
  const cr = toArt(c.x1) - 5;
  const cb = toArt(c.y1);
  const wallTop = cb - 34;
  add({
    id: "cottage",
    layer: "objects",
    x: Math.round((cl + cr) / 2),
    y: cb,
    art: local(cl - 8, cb - 120, cr - cl + 17, 125, Math.round((cl + cr) / 2), cb, (p, ox, oy) => cottage(p, toArt(c.x0) - ox, toArt(c.x1) - ox, cb - oy)),
    shadow: { rx: (cr - cl) / 2 + 4, ry: 4, dx: 8, dy: 1, steps: LAWN_SHADE },
    lights: [cl + 7, cr - 19].map((wx) => ({ x: wx + 6 - Math.round((cl + cr) / 2), y: wallTop + 16 - cb, radius: 30, squash: 0.8 })),
  });

  const oakX = 352;
  const oakY = toArt(PLACES.oak.y1);
  add({
    id: "oak",
    layer: "objects",
    x: oakX,
    y: oakY,
    art: local(oakX - 50, oakY - 110, 100, 114, oakX, oakY, (p, ox, oy) => tree(p, oakX - ox, oakY - oy, 76, 90, 31, { crown: ["leaf0", "leaf1", "leaf2", "leaf3", "leaf4", "leaf5"] })),
    shadow: { rx: 38, ry: 9, dx: 17, steps: LAWN_SHADE },
  });

  add(pond());

  const lawn1 = DECOR_SLOTS["meadow-lawn-1"];
  const things: [string, Layer, number, number, number, number, (p: Pix, x: number, y: number) => void, Shadow?][] = [
    ["shrub-bench", "plants", toArt(lawn1.cx) - 22, toArt(lawn1.base) - 2, 24, 20, (p, x, y) => shrub(p, x, y, 18, 14, 61), { rx: 10, ry: 3, dx: 4, steps: LAWN_SHADE }],
    ["shrub-blue", "plants", 112, 122, 22, 18, (p, x, y) => shrub(p, x, y, 16, 13, 71, ["blue2", "blue3", "blue4"]), { rx: 9, ry: 3, dx: 4, steps: LAWN_SHADE }],
    ["shrub-white", "plants", 384, 226, 32, 26, (p, x, y) => shrub(p, x, y, 26, 20, 73, ["white1", "white2", "white3"]), { rx: 14, ry: 3, dx: 6, steps: LAWN_SHADE }],
    ["shrub-lilac", "plants", 6, 172, 24, 22, (p, x, y) => shrub(p, x, y, 18, 16, 75, ["lilac1", "lilac2", "lilac3"]), { rx: 10, ry: 3, dx: 4, steps: LAWN_SHADE }],
    ["watering-can", "objects", 113, 160, 14, 10, (p, x, y) => wateringCan(p, x - 5, y), { rx: 5, ry: 1.5, steps: LAWN_SHADE }],
    ["mushrooms", "groundDecor", 321, 113, 10, 7, (p, x, y) => mushrooms(p, x - 3, y)],
    ["daisies-1", "groundDecor", 214, 214, 20, 14, (p, x, y) => daisies(p, x, y, 81)],
    ["daisies-2", "groundDecor", 30, 186, 20, 14, (p, x, y) => daisies(p, x, y, 83)],
    ["daisies-3", "groundDecor", 286, 222, 20, 14, (p, x, y) => daisies(p, x, y, 85)],
    ["fence", "objects", 29, 224, 64, 16, (p, x, y) => fence(p, x - 29, y, 58)],
  ];
  for (const [id, layer, x, y, w, h, draw, shadow] of things) {
    add({ id, layer, x, y, art: local(x - Math.ceil(w / 2), y - h + 2, w, h + 2, x, y, (p, ox, oy) => draw(p, x - ox, y - oy)), shadow });
  }
  for (const [i, gx] of [170, 196].entries()) {
    add({
      id: `gate-post-${i + 1}`,
      layer: "objects",
      x: gx,
      y: 220,
      art: local(gx - 4, 209, 10, 14, gx, 220, (p, ox, oy) => {
        const x = gx - ox;
        stone(p, x - 3, 219 - oy, 8, 5);
        p.rect(x - 2, 211 - oy, 6, 9, "stone3");
        p.vline(x - 2, 211 - oy, 219 - oy, "stone4");
        p.vline(x + 3, 211 - oy, 219 - oy, "stone1");
        p.hline(x - 3, x + 4, 210 - oy, "stone5");
      }),
      shadow: { rx: 5, ry: 1.5, dx: 2, steps: LAWN_SHADE },
    });
  }
}

/* ------------------------------------------------------------ the plants */

const TULIPS: Partial<Record<SpeciesId, TulipColour>> = {
  "tulip-red": "wine",
  "tulip-pink": "rose",
  "tulip-yellow": "butter",
  "tulip-white": "white",
  "tulip-purple": "lilac",
};

/** One plant in its slot, at its stage: a drawn asset if there is one, else its generated form. */
function plantAt(id: string, species: SpeciesId, stage: number, x: number, y: number, assets: AssetBook): Drawable {
  const category: Category = species === "cherry-tree" ? "trees" : species.startsWith("rose") || species === "camellia" || species === "hydrangea" ? "plants" : "flowers";
  const drawn = assets.get(category, species);
  const seed = x * 7 + y;
  const layer: Layer = "plants";
  if (drawn) {
    const state = drawn.states?.[Math.min(stage, drawn.states.length - 1)];
    return { id, layer, x, y, art: artOf(drawn, { state }), shadow: { rx: drawn.w / 2, ry: 2, dx: 3, steps: BED_SHADE } };
  }
  if (stage <= 0) return { id, layer, x, y, art: sprout(seed) };
  if (stage === 1) return { id, layer, x, y, art: growing(species, seed), shadow: { rx: 5, ry: 1.5, dx: 2, steps: BED_SHADE } };

  const special = stage >= 3;
  if (species === "cherry-tree") {
    const w = special ? 32 : 28;
    const h = special ? 54 : 48;
    return {
      id,
      layer,
      x,
      y,
      art: generated(w + 20, h + 14, { x: w / 2 + 10, y: h + 11 }, (p, fx, fy) => tree(p, fx, fy, w, h, seed, { blossom: special ? ["white3", "rose4", "white2"] : ["rose4", "rose3", "white3"] })),
      shadow: { rx: w * 0.5, ry: 4, dx: Math.round(w * 0.22), steps: LAWN_SHADE },
    };
  }
  const art = generated(30, 34, { x: 15, y: 31 }, (p, fx, fy) => {
    const t = TULIPS[species];
    if (t) tulips(p, fx, fy, t, seed);
    else if (species === "rose-white" || species === "rose-blue") roseBush(p, fx, fy, species === "rose-white", seed, special ? 1.08 : 1);
    else if (species === "lavender") lavender(p, fx, fy, seed);
    else if (species === "daisy") daisies(p, fx, fy, seed);
    else if (species === "sunflower") sunflower(p, fx, fy, seed);
    else if (species === "hydrangea") shrub(p, fx, fy, 16, 13, seed, ["blue2", "blue3", "blue4"]);
    else if (species === "camellia") shrub(p, fx, fy, 15, 14, seed, ["rose1", "rose2", "rose3"]);
    if (special) sparkle(p, fx, fy, seed);
  });
  return { id, layer, x, y, art, shadow: { rx: 7, ry: 2, dx: 3, steps: BED_SHADE } };
}

/** Stage 0: two leaves breaking the soil. */
function sprout(seed: number): Art {
  return generated(7, 6, { x: 3, y: 5 }, (p, x, y) => {
    p.vline(x, y - 2, y - 1, "leaf2");
    p.set(x - 1, y - 3, "leaf3");
    p.set(x - 2, y - 3, seed % 2 ? "leaf4" : "leaf3");
    p.set(x + 1, y - 2, "leaf2");
    p.set(x + 2, y - 3, "leaf3");
  });
}

/** Stage 1: leaves, no flowers yet (the cherry a sapling). */
function growing(species: SpeciesId, seed: number): Art {
  if (species === "cherry-tree") {
    return generated(14, 22, { x: 7, y: 20 }, (p, x, y) => {
      p.vline(x, y - 10, y, "bark3");
      p.vline(x + 1, y - 8, y, "bark1");
      p.clump(x, y - 14, 5, 5, ["leaf1", "leaf2", "leaf3", "leaf4"], seed);
    });
  }
  return generated(14, 10, { x: 7, y: 8 }, (p, x, y) => {
    p.clump(x, y - 3, 5, 3, species === "lavender" ? ["sage0", "sage1", "sage2", "sage3"] : ["leaf1", "leaf2", "leaf3", "leaf4"], seed);
  });
}

/** A sunflower: a tall stem, two leaves, a gold head with a dark heart. */
function sunflower(p: Pix, cx: number, base: number, seed: number) {
  const r = rng(seed);
  const h = 22 + Math.round(r() * 3);
  p.vline(cx, base - h + 3, base - 1, "leaf2");
  p.vline(cx + 1, base - h + 5, base - 1, "leaf1");
  p.line(cx - 4, base - 9, cx - 1, base - 7, "leaf3");
  p.line(cx + 5, base - 13, cx + 2, base - 11, "leaf2");
  p.ellipse(cx, base - h, 4, 4, (x, y, nx, ny) => (nx * nx + ny * ny < 0.3 ? (nx < 0 && ny < 0 ? "wood3" : "wood1") : ny < 0 && nx < 0.3 ? "butter3" : "butter2"));
}

/** A special plant: a few lit points in the air around it. */
function sparkle(p: Pix, cx: number, base: number, seed: number) {
  const r = rng(seed + 9);
  for (let i = 0; i < 3; i += 1) p.set(Math.round(cx + (r() - 0.5) * 18), Math.round(base - 8 - r() * 18), i === 0 ? "gold4" : "butter3");
}

/** A lotus on the pond: a pad, and at stage 2 and above its flower. */
function lotus(id: string, species: SpeciesId, stage: number, x: number, y: number): Drawable {
  const petal: [ColorName, ColorName] = species === "lotus-pink" ? ["rose3", "rose4"] : ["white2", "white3"];
  return {
    id,
    layer: "groundDecor",
    x,
    y,
    art: generated(14, 8, { x: 7, y: 5 }, (p, fx, fy) => {
      const r = stage <= 0 ? 2.5 : 5;
      p.ellipse(fx, fy - 1, r, r / 2, (px, py, nx, ny) => (nx > 0.1 && Math.abs(ny) < 0.35 && nx < 0.9 ? null : ny < -0.2 ? "leaf4" : "leaf3"));
      p.hline(fx - Math.round(r) + 1, fx + Math.round(r) - 2, fy + 1, "water0");
      if (stage >= 2) {
        p.set(fx - 1, fy - 3, petal[0]);
        p.set(fx, fy - 4, petal[1]);
        p.set(fx + 1, fy - 3, petal[0]);
        p.set(fx, fy - 3, "butter2");
        if (stage >= 3) p.set(fx - 2, fy - 2, petal[1]);
      }
    }),
  };
}

/* ---------------------------------------------------------- decorations */

function decoration(id: string, decorId: DecorId, x: number, y: number, assets: AssetBook): Drawable {
  const drawn = assets.get("decorations", decorId);
  if (drawn) {
    const loop = drawn.kind === "loop" ? animationOf(drawn) : undefined;
    return {
      id,
      layer: "objects",
      x,
      y,
      art: artOf(drawn),
      animation: loop,
      shadow: { rx: Math.max(3, drawn.w / 2), ry: 1.5, dx: 2, steps: LAWN_SHADE },
      lights: decorId.startsWith("lantern") ? [{ x: 0, y: -Math.round(drawn.h * 0.4), radius: 24, squash: 0.7 }] : undefined,
    };
  }
  if (decorId === "bench-garden" || decorId === "bench-carved") {
    return {
      id,
      layer: "objects",
      x,
      y,
      art: generated(24, 14, { x: 11, y: 12 }, (p, fx, fy) => bench(p, fx - 11, fy)),
      shadow: { rx: 13, ry: 3, dx: 2, steps: LAWN_SHADE },
    };
  }
  // not drawn yet: a little marker, so a placed decoration is never invisible in review
  return { id, layer: "objects", x, y, art: marker(), shadow: { rx: 3, ry: 1, dx: 1, steps: LAWN_SHADE } };
}

/** A wooden peg with a blank tag: "drawing still to come" (review only). */
function marker(): Art {
  return generated(9, 12, { x: 4, y: 11 }, (p, x, y) => {
    p.vline(x, y - 6, y, "wood2");
    p.rect(x - 3, y - 10, 7, 5, "cream1");
    p.hline(x - 3, x + 3, y - 10, "cream2");
    p.hline(x - 3, x + 3, y - 6, "wood1");
    p.set(x - 1, y - 8, "rose2");
    p.set(x + 1, y - 8, "rose2");
  });
}

/* ------------------------------------------------------------- the pond */

/** The pond as one ground drawable whose frames move the light on the water. */
function pond(): Drawable {
  const g = PLOTS["meadow-pond"].ground;
  const x0 = toArt(g.x0), y0 = toArt(g.y0), x1 = toArt(g.x1), y1 = toArt(g.y1);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2 + 2;
  const rx = (x1 - x0) / 2 - 2;
  const ry = (y1 - y0) / 2 - 3;
  const bx = Math.floor(cx - rx - 6);
  const by = Math.floor(cy - ry - 22);
  const w = Math.ceil(rx * 2) + 14;
  const h = Math.ceil(ry * 2) + 28;
  const foot = { x: Math.round(cx), y: Math.round(cy + ry) };
  const paint = (glints: number | null) =>
    local(bx, by, w, h, foot.x, foot.y, (p, ox, oy) => {
      const ccx = cx - ox;
      const ccy = cy - oy;
      p.ellipse(ccx, ccy + 1, rx + 3, ry + 3, "soil2");
      p.ellipse(ccx, ccy, rx + 1, ry + 1, "soil1");
      p.ellipse(ccx, ccy, rx, ry, (x, y, nx, ny) => {
        const v = ny + (bayer(x + ox, y + oy) - 0.5) * 0.25;
        return v < -0.7 ? "water1" : v < -0.25 ? "water2" : v < 0.45 ? "water3" : "water4";
      });
      const r = rng(13);
      for (let i = 0; i < 9; i += 1) {
        const y = Math.round(ccy - ry * 0.1 + r() * ry * 0.8);
        const x = Math.round(ccx - rx * 0.7 + r() * rx * 1.3);
        p.hline(x, x + 4 + Math.round(r() * 7), y, i % 3 ? "water5" : "water4");
      }
      if (glints !== null) {
        const rr = rng(50 + glints);
        for (let i = 0; i < 12; i += 1) {
          const y = Math.round(ccy - ry + 2 + rr() * (ry * 2 - 4));
          const x = Math.round(ccx - rx + 2 + rr() * (rx * 2 - 8));
          const len = 2 + Math.round(rr() * 3);
          for (let q = 0; q < len; q += 1) {
            const nx = (x + q - ccx) / rx;
            const ny = (y - ccy) / ry;
            if (nx * nx + ny * ny < 0.85) p.set(x + q, y, y > ccy ? "water5" : "water4");
          }
        }
      }
      for (let a = 0; a < Math.PI * 2; a += 0.22) {
        const x = Math.round(ccx + Math.cos(a) * (rx + 2) - 3);
        const y = Math.round(ccy + Math.sin(a) * (ry + 2) - 1);
        if (Math.sin(a) < -0.2 && r() < 0.35) continue;
        stone(p, x, y, 6 + Math.round(r() * 2), 3, r() < 0.5 ? ["stone0", "stone2", "stone3", "stone4"] : ["stone1", "stone3", "stone4", "stone5"]);
      }
      for (let i = 0; i < 9; i += 1) {
        const x = Math.round(x0 - ox + 4 + i * 1.6);
        const hh = 9 + Math.round(r() * 9);
        const b = Math.round(ccy + 2 - Math.abs(i - 4));
        p.line(x, b, x + (i % 3) - 1, b - hh, i % 2 ? "leaf2" : "leaf3");
        if (i % 3 === 0) p.rect(x + (i % 3) - 1, b - hh - 1, 1, 3, "wood2");
      }
    });
  const still = paint(null);
  return {
    id: "pond",
    layer: "ground",
    x: foot.x,
    y: foot.y,
    art: still,
    animation: { arts: [0, 1, 2].map(paint), durations: [900, 900, 900], alternate: true },
  };
}

/* ---------------------------------------------------- the cottage, fence */

function cottage(p: Pix, x0: number, x1: number, base: number) {
  const wallTop = base - 34;
  const left = x0 + 6;
  const right = x1 - 5;
  p.rect(right - 20, wallTop - 46, 8, 16, "brick2");
  p.vline(right - 20, wallTop - 46, wallTop - 31, "brick3");
  p.vline(right - 13, wallTop - 46, wallTop - 31, "brick1");
  for (let y = wallTop - 44; y < wallTop - 31; y += 3) p.hline(right - 19, right - 14, y, "brick1");
  p.hline(right - 21, right - 12, wallTop - 47, "stone2");
  for (let y = wallTop; y <= base; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const t = (x - left) / (right - left);
      p.set(x, y, t < 0.1 ? "plaster4" : t > 0.92 ? "plaster1" : "plaster3");
    }
  }
  const r = rng(7);
  for (let i = 0; i < 14; i += 1) {
    const sx = Math.round(left + 3 + r() * (right - left - 8));
    const sy = Math.round(wallTop + 3 + r() * 28);
    p.hline(sx, sx + 2 + Math.round(r() * 2), sy, "plaster2");
    p.hline(sx, sx + 2, sy + 1, "plaster1");
  }
  p.hline(left, right, base, "stone1");
  p.hline(left, right, base - 1, "stone2");
  const roofTop = wallTop - 34;
  for (let y = roofTop; y <= wallTop + 1; y += 1) {
    const t = (y - roofTop) / (wallTop + 1 - roofTop);
    const inset = Math.round((1 - t) * 14);
    const course = Math.floor((y - roofTop) / 4);
    for (let x = left - 5 + inset; x <= right + 5 - inset; x += 1) {
      const edge = (y - roofTop) % 4 === 3;
      const seam = (x + (course % 2) * 3) % 6 === 0;
      const lightSide = x < left + 10 + inset;
      p.set(x, y, edge ? "slate0" : seam ? "slate1" : lightSide ? "slate3" : "slate2");
    }
  }
  p.hline(left - 5 + 14, right + 5 - 14, roofTop, "stone4");
  p.hline(left - 6, right + 6, wallTop + 2, "slate0");
  const dx = Math.round((left + right) / 2) - 5;
  p.rect(dx - 1, base - 20, 12, 20, "plaster1");
  p.rect(dx, base - 19, 10, 19, "wine2");
  p.vline(dx, base - 19, base - 1, "wine3");
  p.vline(dx + 9, base - 19, base - 1, "wine1");
  p.hline(dx, dx + 9, base - 19, "wine1");
  for (const [ox, oy] of [[2, 16], [6, 16], [2, 8], [6, 8]]) p.rect(dx + ox, base - oy, 2, 5, "wine1");
  p.set(dx + 8, base - 10, "gold4");
  stone(p, dx - 2, base, 14, 4, ["stone1", "stone3", "stone4", "stone5"]);
  for (const wx of [left + 7, right - 19]) {
    p.rect(wx - 3, wallTop + 8, 3, 13, "sage2");
    p.rect(wx + 13, wallTop + 8, 3, 13, "sage1");
    p.vline(wx - 3, wallTop + 8, wallTop + 20, "sage3");
    p.rect(wx - 1, wallTop + 7, 14, 15, "cream1");
    p.rect(wx, wallTop + 8, 12, 13, "pane1");
    p.rect(wx + 6, wallTop + 8, 1, 13, "cream0");
    p.rect(wx, wallTop + 14, 12, 1, "cream0");
    p.set(wx + 1, wallTop + 9, "pane2");
    p.set(wx + 2, wallTop + 9, "pane2");
    p.set(wx + 1, wallTop + 10, "pane2");
    p.rect(wx + 8, wallTop + 16, 3, 4, "pane0");
    p.hline(wx - 2, wx + 13, wallTop + 22, "wood2");
    p.hline(wx - 2, wx + 13, wallTop + 23, "wood1");
    for (let k = 0; k < 7; k += 1) {
      p.set(wx - 1 + k * 2, wallTop + 21, k % 2 ? "leaf3" : "leaf2");
      p.set(wx + k * 2, wallTop + 20, (["rose3", "white3", "blue3", "rose2", "white2", "blue2", "rose3"] as const)[k]);
    }
  }
  for (let y = base - 2; y > wallTop - 2; y -= 1) {
    const x = left + 1 + Math.round(Math.sin(y / 3) * 1.4);
    p.set(x, y, "leaf2");
    if (y % 3 === 0) p.set(x + 1, y, "leaf3");
    if (y % 5 === 0) p.set(x - 1, y, "white3");
    if (y % 7 === 1) p.set(x + 1, y - 1, "white2");
  }
}

function fence(p: Pix, x0: number, base: number, length: number) {
  p.hline(x0, x0 + length, base - 8, "wood3");
  p.hline(x0, x0 + length, base - 4, "wood3");
  p.hline(x0, x0 + length, base - 3, "wood1");
  for (let x = x0 + 1; x < x0 + length; x += 5) {
    p.vline(x, base - 12, base, "wood4");
    p.vline(x + 1, base - 12, base, "wood2");
    p.set(x, base - 13, "wood5");
  }
}

/* --------------------------------------------------------------- night */

const FIREFLIES: Mote[] = [
  { x: 250, y: 172, path: [[0, 0], [3, -2], [6, -1], [4, 2], [1, 1]], duration: 7, delay: 0, colour: "firefly1", halo: "firefly0" },
  { x: 330, y: 176, path: [[0, 0], [-3, -3], [-5, 0], [-2, 2]], duration: 9, delay: -3, colour: "firefly1", halo: "firefly0" },
  { x: 60, y: 136, path: [[0, 0], [2, -3], [5, -2], [3, 1]], duration: 8, delay: -5, colour: "firefly1", halo: "firefly0" },
  { x: 205, y: 150, path: [[0, 0], [-2, -2], [1, -4], [3, -1]], duration: 10, delay: -2, colour: "firefly1", halo: "firefly0" },
  { x: 128, y: 196, path: [[0, 0], [3, -1], [2, -4], [-1, -2]], duration: 8.5, delay: -6, colour: "firefly1", halo: "firefly0" },
];

const STARS: [number, number, number][] = (() => {
  const r = rng(99);
  return Array.from({ length: 46 }, () => [Math.floor(r() * ART_W), Math.floor(r() * (HORIZON - 30)), r() < 0.15 ? 2 : 1] as [number, number, number]);
})();
