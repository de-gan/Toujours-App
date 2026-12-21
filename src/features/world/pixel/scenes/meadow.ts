/**
 * The Meadow in pixel art (docs/PIXEL_ART_STYLE_GUIDE.md §16; migration
 * phase 1).
 *
 * The scene is built from the same data the garden reads: the world's
 * plants (plot, slot, species, stage, watered today), placed decorations
 * (slot, or the decorating draft's), which plots are open, the cottage's
 * paint and outside restoration, and whether a fire burns. A WorldState's
 * own arrays fit MeadowView as they are. It stands on the live geometry
 * (scene/meadow.ts) at one art pixel per four scene units, so every tap
 * area, panel and rule of the garden sits on this picture unchanged.
 *
 * Rendering only: what a stage *looks* like is decided here; which stage a
 * plant is at, what may be planted or placed where, is the database's.
 *
 * Plants, decorations and the cottage are code-drawn (P-6) under one set of
 * rules: exterior scale, light from the upper left, the shared leaf greens,
 * an ink1 outline on what stands and can be placed (§8), none on foliage,
 * flowers and the ground. A hand-finished asset (registry) replaces its
 * code-drawn form without any change here.
 */
import { DECOR_SLOTS, PLACES, PLOTS, SCENE } from "../../scene/meadow";
import type { CottageColourId, DecorId, PlotId, SlotId, SpeciesId } from "../../constants";
import { ART_H, ART_W, toArt, type Category, type Layer } from "../core";
import type { AssetBook } from "../registry";
import type { ColorName } from "../palette";
import {
  GRASS_SHADE, ROSE_BUD, bed, bench, cloud, daisies, flagstones, hills, lavender, lawn, mushrooms, outline, roseBush, shrub, sky, stone, tree, tulipIn, wateringCan, type TulipColour,
} from "../kit";
import { Pix, bayer, recolour, rng, type Mote } from "../pix";
import { animationOf, artOf, generated, type Animation, type Art, type Drawable, type Light, type SceneSpec, type Shadow } from "../scene";

/** What the Meadow needs from the world. A WorldState's own arrays fit as they are. */
export type MeadowView = {
  plants: readonly { plot_id: PlotId; slot: number; species_id: SpeciesId; stage: number; watered_today?: boolean }[];
  decorations: readonly { decor_id: DecorId; slot_id: SlotId | null }[];
  /** Plots that are open (default: all). A closed bed is wild grass; a closed pond has no lotus spots. */
  unlockedPlots?: readonly PlotId[];
  cottage?: {
    paint?: CottageColourId | "original";
    /** Outside projects finished (exterior-roof, exterior-chimney, exterior-windows); default: all. */
    restored?: readonly string[];
    /** A fire burns inside: smoke from the chimney. */
    smoke?: boolean;
  };
  /** Creatures passing through, in art pixels (cosmetic: nothing is stored). Default: a songbird by the oak. */
  visitors?: readonly { id: string; x: number; y: number; flip?: boolean; pecking?: boolean }[];
};

/** The asset categories this scene draws from: load them before composing. */
export const MEADOW_CATEGORIES = ["decorations", "creatures", "plants", "flowers", "trees"] as const satisfies readonly Category[];

/** Drawable ids, so a page can put a tap target or a selection ring over what it shows. */
export const meadowIds = {
  plant: (plot: PlotId, slot: number) => `plant:${plot}:${slot}`,
  decoration: (slot: SlotId) => `decor:${slot}`,
  visitor: (i: number) => `visitor:${i}`,
  place: (place: "cottage" | "oak" | "pond") => place,
};

const HORIZON = toArt(SCENE.horizon);
const BED_SHADE: Record<ColorName, ColorName> = { ...GRASS_SHADE, soil2: "soil0", soil3: "soil1" };
const LAWN_SHADE: Record<ColorName, ColorName> = GRASS_SHADE;
/** Soil watered today: a shade darker round the plant's foot. */
const DAMP: Record<ColorName, ColorName> = { soil1: "soil0", soil2: "soil1", soil3: "soil2" };
const LEAVES = ["leaf0", "leaf1", "leaf2", "leaf3", "leaf4"];
const SAGE = ["sage0", "sage1", "sage2", "sage3"];
const ALL_PLOTS = Object.keys(PLOTS) as PlotId[];
const EXTERIOR = ["exterior-roof", "exterior-chimney", "exterior-windows"];

/** Build the scene description; compose() paints it. */
export function meadowScene(view: MeadowView, assets: AssetBook): SceneSpec {
  const drawables: Drawable[] = [];
  const add = (d: Drawable) => drawables.push(d);
  const unlocked = new Set(view.unlockedPlots ?? ALL_PLOTS);

  scenery(add, view.cottage);

  for (const plant of view.plants) {
    const geo = PLOTS[plant.plot_id];
    const slot = geo?.slots[plant.slot];
    if (!slot || !unlocked.has(plant.plot_id)) continue;
    const id = meadowIds.plant(plant.plot_id, plant.slot);
    const x = toArt(slot.cx);
    if (geo.kind === "pond") add(lotus(id, plant.species_id, plant.stage, x, toArt(slot.base) - 4));
    else add(plantAt(id, plant, x, toArt(slot.base) + (geo.kind === "orchard" ? 1 : 2), geo.kind === "bed", assets));
  }

  for (const d of view.decorations) {
    if (!d.slot_id) continue;
    const slot = DECOR_SLOTS[d.slot_id];
    add(decoration(meadowIds.decoration(d.slot_id), d.decor_id, toArt(slot.cx), toArt(slot.base), assets));
  }

  const visitors = view.visitors ?? [{ id: "songbird", x: 326, y: 126, pecking: true }];
  visitors.forEach((v, i) => {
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
    base: (p) => ground(p, unlocked),
    drawables,
    motes: [...FIREFLIES, ...BUTTERFLIES],
    stars: STARS,
    moon: { x: 236, y: 15 },
  };
}

/* ------------------------------------------------------------- portraits */

/** A plant's art at a stage, by itself (panels and lists), cut to its pixels. */
export function plantPortrait(species: SpeciesId, stage: number, assets: AssetBook): Pix {
  const lotusLike = species.startsWith("lotus");
  const d = lotusLike
    ? lotus("portrait", species, stage, 20, 20)
    : plantAt("portrait", { plot_id: "meadow-bed-1", slot: 0, species_id: species, stage }, 40, 60, false, assets);
  return framed(d.art.pix);
}

/** A decoration's art by itself (panels, the shop, storage). */
export function decorationPortrait(id: DecorId, assets: AssetBook): Pix {
  return framed(decoration("portrait", id, 40, 60, assets).art.pix);
}

/** A pixel of room round a portrait, so nothing touches the frame. */
function framed(pix: Pix): Pix {
  const out = new Pix(pix.w + 2, pix.h + 2);
  out.blit(pix, 1, 1);
  return out;
}

/* ------------------------------------------------------------ the ground */

/** Sky, hills, lawn, hedge, paths and the plots' ground: painted straight into the picture. */
function ground(p: Pix, unlocked: ReadonlySet<PlotId>) {
  sky(p, 0, HORIZON - 6);
  cloud(p, 120, 30, 46, 3);
  cloud(p, 262, 18, 34, 5);
  cloud(p, 330, 44, 26, 9);
  hills(p, HORIZON, 11);
  lawn(p, 0, HORIZON - 4, ART_W, ART_H, 21);
  // the hedge along the back: the garden's boundary
  for (let x = 96; x < 312; x += 9) p.clump(x, HORIZON - 2, 7, 4, ["leaf0", "leaf1", "leaf2", "leaf3"], x);
  p.hline(96, 312, HORIZON + 1, "grass1");
  flagstones(p, [[182, 230], [188, 206], [176, 188], [146, 174], [127, 156], [118, 140], [96, 124], [68, 119]], 12, 4);
  flagstones(p, [[186, 196], [214, 184], [240, 172], [258, 162]], 9, 7);
  for (const id of ["meadow-bed-4", "meadow-bed-1", "meadow-bed-2", "meadow-bed-3", "meadow-orchard"] as const) {
    const g = PLOTS[id].ground;
    const [x0, y0, x1, y1] = [toArt(g.x0), toArt(g.y0), toArt(g.x1), toArt(g.y1)];
    if (!unlocked.has(id)) wildGrass(p, x0, y0, x1, y1, x0);
    else if (PLOTS[id].kind === "orchard") for (const s of PLOTS[id].slots) mulch(p, toArt(s.cx), toArt(s.base));
    else bed(p, x0, y0 - 1, x1, y1 + 1, x0);
  }
}

/** A closed plot: the lawn grown long, darker, with tall blades. */
function wildGrass(p: Pix, x0: number, y0: number, x1: number, y1: number, seed: number) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2 + 1;
  const rx = (x1 - x0) / 2;
  const ry = (y1 - y0) / 2;
  p.ellipse(cx, cy, rx, ry, (x, y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    if (d > 0.8 && bayer(x, y) < (d - 0.8) / 0.2) return null;
    return ny < -0.2 ? "grass2" : "grass1";
  });
  const r = rng(seed);
  for (let i = 0; i < Math.round(rx * 1.6); i += 1) {
    const x = Math.round(cx + (r() - 0.5) * rx * 1.8);
    const y = Math.round(cy + (r() - 0.3) * ry * 1.2);
    const h = 2 + Math.round(r() * 3);
    p.line(x, y, x + (r() < 0.5 ? -1 : 1), y - h, r() < 0.5 ? "grass4" : "grass3");
  }
}

/** An orchard tree's ring of bare earth. */
function mulch(p: Pix, cx: number, base: number) {
  p.ellipse(cx + 1, base, 11, 3.5, (x, y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    if (d > 0.7 && bayer(x, y) < (d - 0.7) / 0.3) return null;
    return ny < 0 ? "soil2" : "soil1";
  });
}

/* -------------------------------------------------------- the scenery */

/**
 * Art drawn in a box of the scene, with its foot at (footX, footY): kit
 * generators paint in scene coordinates, shifted by the box's corner.
 */
function local(x0: number, y0: number, w: number, h: number, footX: number, footY: number, draw: (p: Pix, ox: number, oy: number) => void): Art {
  return generated(w, h, { x: footX - x0, y: footY - y0 }, (p) => draw(p, x0, y0));
}

/** The cottage's paint (COTTAGE_COLOUR_IDS): shutters and door, each a shade, a body and a light. */
const PAINTS: Record<CottageColourId | "original", { shutter: [ColorName, ColorName, ColorName]; door: [ColorName, ColorName, ColorName] }> = {
  original: { shutter: ["sage1", "sage2", "sage3"], door: ["wood1", "wood2", "wood3"] },
  "cottage-sky": { shutter: ["blue2", "blue3", "blue4"], door: ["blue1", "blue2", "blue3"] },
  "cottage-rose": { shutter: ["rose2", "rose3", "rose4"], door: ["rose0", "rose1", "rose2"] },
  "cottage-honey": { shutter: ["gold2", "gold3", "gold4"], door: ["wood1", "wood2", "wood3"] },
  "cottage-plum": { shutter: ["lilac1", "lilac2", "lilac3"], door: ["plaster3", "cream0", "cream1"] },
};

/** Things that are always there: the cottage, the oak, the pond, shrubs and the gate. */
function scenery(add: (d: Drawable) => void, house: MeadowView["cottage"]) {
  const c = PLACES.cottage;
  const cl = toArt(c.x0) + 6;
  const cr = toArt(c.x1) - 5;
  const cb = toArt(c.y1);
  const cx = Math.round((cl + cr) / 2);
  const wallTop = cb - 34;
  const restored = new Set(house?.restored ?? EXTERIOR);
  const paint = PAINTS[house?.paint ?? "original"] ?? PAINTS.original;
  const look = { paint, roof: restored.has("exterior-roof"), chimney: restored.has("exterior-chimney"), windows: restored.has("exterior-windows") };
  add({
    id: meadowIds.place("cottage"),
    layer: "objects",
    x: cx,
    y: cb,
    art: local(cl - 8, cb - 120, cr - cl + 17, 125, cx, cb, (p, ox, oy) => cottage(p, toArt(c.x0) - ox, toArt(c.x1) - ox, cb - oy, look)),
    shadow: { rx: (cr - cl) / 2 + 4, ry: 4, dx: 8, dy: 1, steps: LAWN_SHADE },
    lights: [cl + 7, cr - 19].map((wx) => ({ x: wx + 6 - cx, y: wallTop + 16 - cb, radius: 30, squash: 0.8 })),
  });
  if (house?.smoke) {
    // the chimney's top: cottage() puts it at right - 20 … right - 13, wallTop - 47
    const sx = cr - 16;
    const sy = wallTop - 48;
    const frames = [0, 1, 2, 3].map((k) => smoke(k));
    add({ id: "smoke", layer: "effects", x: sx, y: sy, art: frames[0], animation: { arts: frames, durations: [700, 700, 700, 700] } });
  }

  const oakX = 352;
  const oakY = toArt(PLACES.oak.y1);
  add({
    id: meadowIds.place("oak"),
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
    ["shrub-blue", "plants", 100, 124, 22, 18, (p, x, y) => shrub(p, x, y, 16, 13, 71, ["blue2", "blue3", "blue4"]), { rx: 9, ry: 3, dx: 4, steps: LAWN_SHADE }],
    ["shrub-white", "plants", 389, 150, 28, 24, (p, x, y) => shrub(p, x, y, 22, 18, 73, ["white1", "white2", "white3"]), { rx: 12, ry: 3, dx: 5, steps: LAWN_SHADE }],
    ["shrub-lilac", "plants", 6, 172, 24, 22, (p, x, y) => shrub(p, x, y, 18, 16, 75, ["lilac1", "lilac2", "lilac3"]), { rx: 10, ry: 3, dx: 4, steps: LAWN_SHADE }],
    ["watering-can", "objects", 113, 160, 16, 12, (p, x, y) => { wateringCan(p, x - 5, y); outline(p); }, { rx: 5, ry: 1.5, steps: LAWN_SHADE }],
    ["mushrooms", "groundDecor", 321, 113, 10, 7, (p, x, y) => mushrooms(p, x - 3, y)],
    ["daisies-1", "groundDecor", 214, 214, 20, 14, (p, x, y) => daisies(p, x, y, 81)],
    ["daisies-2", "groundDecor", 30, 186, 20, 14, (p, x, y) => daisies(p, x, y, 83)],
    ["daisies-3", "groundDecor", 286, 222, 20, 14, (p, x, y) => daisies(p, x, y, 85)],
  ];
  for (const [id, layer, x, y, w, h, draw, shadow] of things) {
    add({ id, layer, x, y, art: local(x - Math.ceil(w / 2), y - h + 2, w, h + 2, x, y, (p, ox, oy) => draw(p, x - ox, y - oy)), shadow });
  }
  // the gate: two stone posts where the path leaves the garden (the gate slot stands between them)
  for (const [i, gx] of [170, 196].entries()) {
    add({
      id: `gate-post-${i + 1}`,
      layer: "objects",
      x: gx,
      y: 220,
      art: local(gx - 5, 208, 12, 15, gx, 220, (p, ox, oy) => {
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

/** Four frames of smoke above the chimney, puffs rising and thinning. Foot: the chimney's top. */
function smoke(k: number): Art {
  return generated(14, 26, { x: 4, y: 25 }, (p, x, y) => {
    const puffs: [number, number, number][] = [[0, -3, 2], [2, -9, 2.5], [4, -15, 3], [5, -21, 2.5]];
    puffs.forEach(([dx, dy, r], i) => {
      const rise = dy - k * 1.5;
      if (rise < -23) return;
      const tone = i < 2 ? "white2" : i < 3 ? "white1" : "stone4";
      p.ellipse(x + dx + (k % 2), y + rise, r, r * 0.8, (px, py, nx, ny) => (ny < -0.2 && nx < 0.2 ? "white3" : tone));
    });
  });
}

/* ------------------------------------------------------------ the plants */

export type Petals = { shade: ColorName; mid: ColorName; light: ColorName };

export const PETALS: Record<SpeciesId, Petals> = {
  "tulip-red": { shade: "wine2", mid: "wine3", light: "wine4" },
  "tulip-pink": { shade: "rose2", mid: "rose3", light: "rose4" },
  "tulip-yellow": { shade: "butter1", mid: "butter2", light: "butter3" },
  "tulip-white": { shade: "white1", mid: "white2", light: "white3" },
  "tulip-purple": { shade: "lilac1", mid: "lilac2", light: "lilac3" },
  daisy: { shade: "white2", mid: "white3", light: "white3" },
  lavender: { shade: "lilac1", mid: "lilac2", light: "lilac3" },
  sunflower: { shade: "butter1", mid: "butter2", light: "butter3" },
  hydrangea: { shade: "blue2", mid: "blue3", light: "blue4" },
  "rose-white": { shade: "white1", mid: "white2", light: "white3" },
  "rose-blue": { shade: "blue1", mid: "blue2", light: "blue3" },
  "lotus-white": { shade: "white2", mid: "white3", light: "white3" },
  "lotus-pink": { shade: "rose3", mid: "rose4", light: "white3" },
  camellia: { shade: "rose0", mid: "rose1", light: "rose2" },
  "cherry-tree": { shade: "rose3", mid: "rose4", light: "white3" },
};

const TULIPS: Partial<Record<SpeciesId, TulipColour>> = {
  "tulip-red": "wine",
  "tulip-pink": "rose",
  "tulip-yellow": "butter",
  "tulip-white": "white",
  "tulip-purple": "lilac",
};

/** Flowers that give a little light of their own once they bloom (as the SVG Meadow had). */
const GLOWS = new Set<SpeciesId>(["rose-white", "rose-blue", "tulip-white", "lotus-white", "lotus-pink"]);

type PlantIn = MeadowView["plants"][number];

/**
 * One plant in its slot, at its stage. Every species follows one ladder, so
 * stages read the same across the collection and each grows into the next:
 *   0 seedling: two leaves breaking the soil (sage for lavender);
 *   1 growing: the plant's own leaves at two-thirds size, closed buds in its colour;
 *   2 in bloom: the full plant;
 *   3 in full glory: larger and fuller, with a few lit points about it.
 * A drawn asset (category flowers, plants or trees; states = the stages) wins.
 */
function plantAt(id: string, plant: PlantIn, x: number, y: number, inBed: boolean, assets: AssetBook): Drawable {
  const species = plant.species_id;
  const stage = Math.max(0, Math.min(3, plant.stage));
  const category: Category = species === "cherry-tree" ? "trees" : species === "lavender" || species === "hydrangea" || species === "camellia" ? "plants" : "flowers";
  const drawn = assets.get(category, species);
  const seed = x * 7 + y;
  const damp: Shadow[] = inBed && plant.watered_today ? [{ rx: 7, ry: 2, dx: 0, dy: 0, steps: DAMP }] : [];
  const lights: Light[] | undefined = GLOWS.has(species) && stage >= 2 ? [{ x: 0, y: -8, radius: stage === 3 ? 12 : 9, strength: 0.55, kind: "fey" }] : undefined;
  const base = { id, layer: "plants" as Layer, x, y, lights };

  if (drawn) {
    const state = drawn.states?.[Math.min(stage, drawn.states.length - 1)];
    return { ...base, art: artOf(drawn, { state }), shadow: [{ rx: drawn.w / 2, ry: 2, dx: 3, steps: BED_SHADE }, ...damp] };
  }
  if (species === "cherry-tree") return { ...base, ...cherry(stage, seed) };

  const art = generated(36, 40, { x: 18, y: 36 }, (p, fx, fy) => paintPlant(p, species, stage, fx, fy, seed, 0));
  const shadowW = stage === 0 ? 3 : stage === 1 ? 5 : stage === 3 ? 9 : 7;
  const shadow: Shadow[] = [{ rx: shadowW, ry: stage === 0 ? 1 : 2, dx: stage === 0 ? 1 : 3, steps: BED_SHADE }, ...damp];
  // tall flowers lean in the breeze: two frames, each clump at its own pace
  const sways = stage >= 2 && TULIPS[species] !== undefined;
  const animation: Animation | undefined = sways
    ? {
        arts: [art, generated(36, 40, { x: 18, y: 36 }, (p, fx, fy) => paintPlant(p, species, stage, fx, fy, seed, seed % 2 ? 1 : -1))],
        durations: [1700 + (seed % 5) * 200, 1500],
        delay: -((seed % 7) * 0.4),
      }
    : undefined;
  return { ...base, art, shadow, animation };
}

function paintPlant(p: Pix, species: SpeciesId, stage: number, x: number, y: number, seed: number, lean: number) {
  const petals = PETALS[species];
  if (stage === 0) return sprout(p, x, y, species === "lavender" ? SAGE : LEAVES, seed);
  const tulip = TULIPS[species];
  if (tulip) {
    if (stage === 1) return budding(p, x, y, petals, seed, 2, 10);
    tulipClump(p, x, y, tulip, seed, lean, stage === 3 ? 4 : 3);
  } else if (species === "rose-white" || species === "rose-blue") {
    if (stage === 1) {
      p.clump(x, y - 4, 5, 4, LEAVES, seed);
      const bud = recolour(ROSE_BUD, { b: petals.mid, c: petals.light });
      p.sprite(bud, x - 3, y - 9);
      p.sprite(bud, x + 1, y - 8);
      return;
    }
    roseBush(p, x, y, species === "rose-white", seed, stage === 3 ? 1.2 : 1);
  } else if (species === "lavender") {
    if (stage === 1) {
      p.clump(x, y - 3, 5, 3, SAGE, seed);
      for (let i = -3; i <= 3; i += 2) {
        p.vline(x + i, y - 9 + Math.abs(i), y - 5, "sage2");
        p.set(x + i, y - 9 + Math.abs(i), "lilac1");
      }
      return;
    }
    lavender(p, x, y, seed);
    if (stage === 3) {
      lavender(p, x - 4, y + 1, seed + 1);
      lavender(p, x + 4, y + 1, seed + 2);
    }
  } else if (species === "daisy") {
    if (stage === 1) {
      p.clump(x, y - 2, 5, 2, ["leaf1", "leaf2", "leaf3", "leaf4"], seed);
      for (const dx of [-3, 0, 3]) p.set(x + dx, y - 5 + Math.abs(dx) / 3, "white2");
      return;
    }
    p.clump(x, y - 2, 6, 2, ["leaf1", "leaf2", "leaf3"], seed);
    daisies(p, x, y, seed);
    if (stage === 3) {
      daisies(p, x - 3, y + 1, seed + 1);
      daisies(p, x + 4, y - 1, seed + 2);
    }
  } else if (species === "sunflower") {
    if (stage === 1) {
      p.vline(x, y - 12, y - 1, "leaf2");
      p.line(x - 3, y - 6, x - 1, y - 5, "leaf3");
      p.line(x + 3, y - 8, x + 1, y - 7, "leaf2");
      p.rect(x - 1, y - 14, 2, 2, "leaf4");
      p.set(x, y - 14, petals.light);
      return;
    }
    sunflower(p, x, y, seed, 0);
    if (stage === 3) sunflower(p, x + 5, y, seed + 1, 6);
  } else if (species === "hydrangea" || species === "camellia") {
    const heads = [petals.shade, petals.mid, petals.light];
    if (stage === 1) {
      shrub(p, x, y, 11, 9, seed);
      for (const [dx, dy] of [[-2, -6], [2, -7], [0, -4]]) p.set(x + dx, y + dy, species === "hydrangea" ? "sage4" : petals.shade);
      return;
    }
    const big = stage === 3 ? 1.25 : 1;
    shrub(p, x, y, Math.round((species === "hydrangea" ? 16 : 15) * big), Math.round((species === "hydrangea" ? 13 : 14) * big), seed, heads);
    if (species === "camellia") for (const [dx, dy] of [[-4, -9], [3, -11], [0, -6]]) camelliaBloom(p, x + dx, y + dy, petals);
  }
  if (stage === 3) sparkle(p, x, y, seed);
}

/** Stage 0: two leaves breaking the soil. */
function sprout(p: Pix, x: number, y: number, tones: readonly ColorName[], seed: number) {
  p.vline(x, y - 2, y - 1, tones[2]);
  p.set(x - 1, y - 3, tones[3]);
  p.set(x - 2, y - 3, seed % 2 ? tones[3] : tones[2]);
  p.set(x + 1, y - 2, tones[2]);
  p.set(x + 2, y - 3, tones[3]);
}

/** Stage 1 of the bulbs: blades, and closed buds on short stems. */
function budding(p: Pix, x: number, y: number, petals: Petals, seed: number, count: number, height: number) {
  const r = rng(seed);
  p.line(x - 4, y - 5, x - 2, y - 1, "leaf3");
  p.line(x + 4, y - 6, x + 2, y - 1, "leaf2");
  p.line(x - 1, y - 4, x, y - 1, "leaf3");
  for (let i = 0; i < count; i += 1) {
    const bx = x + (i === 0 ? -2 : 2);
    const h = height - 2 + Math.round(r() * 3);
    p.vline(bx, y - h + 2, y - 1, "leaf2");
    p.set(bx, y - h, petals.mid);
    p.set(bx, y - h + 1, petals.shade);
    p.set(bx + 1, y - h + 1, "leaf3");
  }
}

/** Tulips in a clump: straight stems, long blades, a cup each. */
function tulipClump(p: Pix, cx: number, base: number, colour: TulipColour, seed: number, lean: number, heads: number) {
  const r = rng(seed);
  const xs = heads === 4 ? [-6, -2, 2, 6] : [-4, 0, 4];
  xs.forEach((dx, i) => {
    const hgt = 14 + Math.round(r() * 5) + (i === Math.floor(xs.length / 2) ? 2 : 0);
    const x = cx + dx;
    const l = i % 2 ? lean : -lean;
    p.line(x, base - 1, x + l, base - hgt + 3, "leaf2");
    if (i % 2 === 0) p.set(x + 1, base - Math.round(hgt / 2), "leaf3");
    p.sprite(tulipIn(colour), x - 2 + l, base - hgt - 1);
  });
  p.line(cx - 6, base - 6, cx - 3, base - 1, "leaf3");
  p.line(cx - 5, base - 7, cx - 2, base - 1, "leaf2");
  p.line(cx + 6, base - 7, cx + 3, base - 1, "leaf2");
  p.line(cx + 7, base - 6, cx + 4, base - 1, "leaf1");
  p.line(cx - 1, base - 4, cx, base - 1, "leaf3");
}

/** A sunflower: a tall stem, two leaves, a gold head with a dark heart. `lower` shortens it. */
function sunflower(p: Pix, cx: number, base: number, seed: number, lower: number) {
  const r = rng(seed);
  const h = 22 + Math.round(r() * 3) - lower;
  p.vline(cx, base - h + 3, base - 1, "leaf2");
  p.vline(cx + 1, base - h + 5, base - 1, "leaf1");
  p.line(cx - 4, base - 9, cx - 1, base - 7, "leaf3");
  p.line(cx + 5, base - 13 + Math.floor(lower / 2), cx + 2, base - 11 + Math.floor(lower / 2), "leaf2");
  const rr = lower ? 3 : 4;
  p.ellipse(cx, base - h, rr, rr, (x, y, nx, ny) => (nx * nx + ny * ny < 0.3 ? (nx < 0 && ny < 0 ? "wood3" : "wood1") : ny < 0 && nx < 0.3 ? "butter3" : "butter2"));
}

/** A camellia flower: a round, layered bloom, 3 × 3. */
function camelliaBloom(p: Pix, x: number, y: number, petals: Petals) {
  p.set(x, y, petals.light);
  p.set(x + 1, y, petals.mid);
  p.set(x - 1, y + 1, petals.mid);
  p.set(x, y + 1, "butter2");
  p.set(x + 1, y + 1, petals.shade);
  p.set(x, y + 2, petals.shade);
}

/** In full glory: a few lit points in the air around the plant. */
function sparkle(p: Pix, cx: number, base: number, seed: number) {
  const r = rng(seed + 9);
  for (let i = 0; i < 3; i += 1) p.set(Math.round(cx + (r() - 0.5) * 20), Math.round(base - 8 - r() * 18), i === 0 ? "gold4" : "butter3");
}

/** The cherry: a sprout, a sapling, a tree in blossom, then a larger one shedding petals. */
function cherry(stage: number, seed: number): Pick<Drawable, "art" | "shadow"> {
  if (stage === 0) return { art: generated(7, 6, { x: 3, y: 5 }, (p, x, y) => sprout(p, x, y, LEAVES, seed)) };
  if (stage === 1) {
    return {
      art: generated(16, 24, { x: 8, y: 22 }, (p, x, y) => {
        p.vline(x, y - 11, y, "bark3");
        p.vline(x + 1, y - 9, y, "bark1");
        p.line(x, y - 8, x - 3, y - 11, "bark2");
        p.clump(x, y - 15, 6, 5, ["leaf1", "leaf2", "leaf3", "leaf4"], seed);
        for (const [dx, dy] of [[-3, -16], [2, -18], [3, -13]]) p.set(x + dx, y + dy, "rose3");
      }),
      shadow: { rx: 5, ry: 1.5, dx: 2, steps: LAWN_SHADE },
    };
  }
  const glory = stage === 3;
  const w = glory ? 32 : 28;
  const h = glory ? 54 : 48;
  return {
    art: generated(w + 24, h + 18, { x: w / 2 + 12, y: h + 13 }, (p, fx, fy) => {
      tree(p, fx, fy, w, h, seed, { blossom: glory ? ["white3", "rose4", "white2"] : ["rose4", "rose3", "white3"] });
      if (glory) {
        // petals on the grass round its foot, and a few still falling
        const r = rng(seed + 3);
        for (let i = 0; i < 12; i += 1) p.set(Math.round(fx + (r() - 0.4) * w * 0.9), Math.round(fy - 1 + r() * 4), r() < 0.5 ? "rose4" : "white3");
        for (let i = 0; i < 4; i += 1) p.set(Math.round(fx + (r() - 0.2) * w), Math.round(fy - 6 - r() * 10), "rose4");
        sparkle(p, fx, fy - 20, seed);
      }
    }),
    shadow: { rx: w * 0.5, ry: 4, dx: Math.round(w * 0.22), steps: LAWN_SHADE },
  };
}

/** A lotus on the pond: a pad, a closed bud on its stem, an open flower, then a second flower on its own pad. */
function lotus(id: string, species: SpeciesId, stage: number, x: number, y: number): Drawable {
  const petals = PETALS[species];
  const tone = { S: petals.shade, M: petals.mid, L: petals.light, B: "butter2", G: "leaf2" } as const;
  const stamp = (p: Pix, rows: readonly string[], left: number, top: number) =>
    rows.forEach((row, ry) => [...row].forEach((ch, rx) => ch in tone && p.set(left + rx, top + ry, tone[ch as keyof typeof tone])));
  const OPEN = ["...L...", ".S.M.S.", ".MSLSM.", "SMMBMMS", ".SMMMS."];
  const SMALL = [".L.", "SBS", ".M."];
  const BUD = [".L.", "SMS", "SMS", ".G.", ".G."];
  return {
    id,
    layer: "groundDecor",
    x,
    y,
    lights: GLOWS.has(species) && stage >= 2 ? [{ x: 0, y: -5, radius: stage === 3 ? 12 : 9, strength: 0.55, kind: "fey" }] : undefined,
    art: generated(20, 14, { x: 9, y: 10 }, (p, fx, fy) => {
      const pad = (cx: number, cy: number, r: number) => {
        p.ellipse(cx, cy, r, r / 2, (px, py, nx, ny) => (nx > 0.1 && Math.abs(ny) < 0.35 && nx < 0.9 ? null : ny < -0.2 ? "leaf4" : "leaf3"));
        p.hline(cx - Math.round(r) + 1, cx + Math.round(r) - 2, cy + Math.ceil(r / 2), "water0");
      };
      pad(fx, fy - 1, stage === 0 ? 2.5 : 5);
      if (stage >= 3) pad(fx + 6, fy, 3);
      if (stage === 1) stamp(p, BUD, fx - 1, fy - 7);
      if (stage >= 2) stamp(p, OPEN, fx - 3, fy - 7);
      if (stage >= 3) stamp(p, SMALL, fx + 5, fy - 3);
    }),
  };
}

/* ---------------------------------------------------------- decorations */

/** Code-drawn decorations (DECOR_IDS), each at its tap box's size (art/looks.ts DECOR_BOX ÷ 4), standing on (x, y). */
const DECOR_DRAW: Record<DecorId, { draw: (p: Pix, x: number, y: number) => void; layer?: Layer; shadow?: [number, number]; frames?: number; light?: Light }> = {
  "bench-garden": { draw: (p, x, y) => { bench(p, x - 11, y); outline(p); }, shadow: [13, 3] },
  "bench-carved": { draw: carvedBench, shadow: [13, 3] },
  "swing-oak": { draw: swing, shadow: [7, 1.5] },
  "lantern-brass": { draw: brassLantern, shadow: [3, 1], light: { x: 0, y: -18, radius: 22, squash: 0.7 } },
  "lantern-paper": { draw: paperLantern, shadow: [4, 1], light: { x: 2, y: -18, radius: 22, squash: 0.7 } },
  "fountain-stone": { draw: (p, x, y) => fountain(p, x, y, 0), shadow: [13, 3], frames: 3 },
  "arch-roses": { draw: roseArch, shadow: [13, 2.5] },
  "stones-mossy": { draw: mossyStones, shadow: [11, 2] },
  "birdhouse-cottage": { draw: birdhouse, shadow: [4, 1] },
  "statue-hare": { draw: hare, shadow: [6, 1.5] },
  "fence-picket": { draw: picketFence, shadow: [21, 1.5] },
  "pond-lilypads": { draw: lilyPads, layer: "groundDecor" },
  "pond-footbridge": { draw: footbridge, shadow: [14, 2] },
  "table-bistro": { draw: bistroTable, shadow: [8, 2] },
  "chair-wicker": { draw: wickerChair, shadow: [6, 2] },
};

function decoration(id: string, decorId: DecorId, x: number, y: number, assets: AssetBook): Drawable {
  const spec = DECOR_DRAW[decorId];
  const drawn = assets.get("decorations", decorId);
  const shadow: Shadow | undefined = spec.shadow ? { rx: spec.shadow[0], ry: spec.shadow[1], dx: 2, steps: LAWN_SHADE } : undefined;
  const lights = spec.light ? [spec.light] : undefined;
  const layer = spec.layer ?? "objects";
  if (drawn) {
    const loop = drawn.kind === "loop" ? animationOf(drawn) : undefined;
    return { id, layer, x, y, art: artOf(drawn), animation: loop, shadow, lights };
  }
  const paint = (frame: number) =>
    generated(64, 52, { x: 28, y: 48 }, (p, fx, fy) => (decorId === "fountain-stone" ? fountain(p, fx, fy, frame) : spec.draw(p, fx, fy)));
  const art = paint(0);
  const animation: Animation | undefined = spec.frames ? { arts: Array.from({ length: spec.frames }, (_, k) => paint(k)), durations: Array(spec.frames).fill(260) } : undefined;
  return { id, layer, x, y, art, animation, shadow, lights };
}

/* The pieces: outlined (§8) last, thin parts (ropes, posts under 6 px) after the outline. */

function carvedBench(p: Pix, x: number, y: number) {
  const l = x - 12;
  const r = x + 12;
  // the carved back: an arch of dark oak with three heart-shaped openings
  for (let bx = l + 2; bx <= r - 2; bx += 1) {
    const t = (bx - x) / 11;
    const top = y - 14 + Math.round(t * t * 3);
    p.vline(bx, top, y - 8, bx < x - 6 ? "wood4" : "wood3");
    p.set(bx, top, "wood5");
  }
  for (const hx of [x - 6, x, x + 6]) {
    p.set(hx - 1, y - 11, "ink1");
    p.set(hx + 1, y - 11, "ink1");
    p.hline(hx - 1, hx + 1, y - 10, "ink1");
    p.set(hx, y - 9, "ink1");
  }
  // the seat and arms
  p.hline(l, r, y - 6, "wood5");
  p.hline(l, r, y - 5, "wood4");
  p.hline(l + 1, r - 1, y - 4, "wood2");
  for (const ax of [l, r]) {
    p.vline(ax, y - 9, y - 6, "wood3");
    p.set(ax, y - 10, "wood5");
  }
  for (const lx of [l + 1, r - 1]) p.vline(lx, y - 3, y, "wood1");
  outline(p);
}

function swing(p: Pix, x: number, y: number) {
  // the seat on its own, outlined; then the ropes up to a low limb of the oak,
  // which reaches out of the crown to the right (the slot stands under it)
  p.hline(x - 6, x + 6, y - 6, "wood5");
  p.hline(x - 6, x + 6, y - 5, "wood3");
  p.hline(x - 5, x + 5, y - 4, "wood1");
  outline(p);
  const limb = (lx: number) => Math.round(y - 38 - (lx - (x - 9)) * 0.22);
  for (let lx = x - 9; lx <= x + 20; lx += 1) {
    const ly = limb(lx);
    p.set(lx, ly, "bark3");
    p.set(lx, ly + 1, lx > x + 8 ? "bark2" : "bark1");
    if (lx > x + 8) p.set(lx, ly - 1, "bark2");
  }
  p.clump(x - 9, limb(x - 9) - 2, 3, 2, ["leaf1", "leaf2", "leaf3", "leaf4"], x);
  for (const rx of [x - 5, x + 5]) {
    const top = limb(rx) + 2;
    p.vline(rx, top, y - 7, "cream0");
    for (let ry = top + 1; ry < y - 7; ry += 3) p.set(rx, ry, "plaster2");
  }
}

function brassLantern(p: Pix, x: number, y: number) {
  // stand-in for the hand-finished lantern (used only if its asset is missing)
  p.rect(x - 3, y - 20, 7, 8, "lamp1");
  p.vline(x, y - 20, y - 13, "gold2");
  p.hline(x - 4, x + 4, y - 21, "gold3");
  p.hline(x - 2, x + 2, y - 22, "gold2");
  p.hline(x - 3, x + 3, y - 12, "gold2");
  p.rect(x - 1, y - 11, 2, 10, "slate2");
  p.hline(x - 3, x + 3, y - 1, "slate1");
  outline(p);
}

function paperLantern(p: Pix, x: number, y: number) {
  // the lantern itself: a round paper globe, glowing from within after dark
  const ly = y - 17;
  p.ellipse(x + 3, ly, 4, 4, (px, py, nx, ny) => (Math.abs(ny) > 0.8 ? "rose2" : ny < -0.1 && nx < 0.2 ? "lamp2" : ny > 0.5 ? "lamp0" : "lamp1"));
  p.hline(x + 1, x + 5, ly - 4, "rose1");
  p.hline(x + 1, x + 5, ly + 4, "rose1");
  outline(p);
  // the post and its crook (1 px: no outline), the cord
  p.vline(x - 2, y - 24, y, "wood2");
  p.vline(x - 3, y - 23, y, "wood3");
  p.hline(x - 3, x + 3, y - 24, "wood3");
  p.vline(x + 3, y - 23, ly - 5, "ink1");
  p.hline(x - 4, x - 1, y, "wood1");
}

function fountain(p: Pix, x: number, y: number, frame: number) {
  // basin: a stone ring holding water, lit from the upper left
  p.ellipse(x, y - 4, 12, 4, (px, py, nx) => (nx < -0.5 ? "stone4" : nx > 0.6 ? "stone2" : "stone3"));
  p.rect(x - 12, y - 4, 25, 3, "stone2");
  p.hline(x - 11, x + 11, y - 2, "stone1");
  p.ellipse(x, y - 5, 10, 2.5, (px, py, nx) => (nx < -0.3 ? "water4" : "water3"));
  // column and upper bowl
  p.rect(x - 1, y - 18, 3, 13, "stone3");
  p.vline(x - 1, y - 18, y - 6, "stone4");
  p.ellipse(x, y - 19, 6, 2, (px, py, nx) => (nx < -0.3 ? "stone4" : "stone2"));
  p.hline(x - 4, x + 4, y - 20, "water4");
  p.set(x, y - 22, "stone4");
  p.set(x, y - 23, "water5");
  outline(p);
  // the water falling from the bowl, moving down a pixel each frame (no outline)
  for (const side of [-1, 1]) {
    const sx = x + side * 6;
    for (let k = 0; k < 8; k += 1) {
      const fy = y - 18 + k;
      if ((k + frame) % 3 === 0) p.set(sx + (k > 4 ? side : 0), fy, "water5");
      else if ((k + frame) % 3 === 1) p.set(sx + (k > 4 ? side : 0), fy, "water4");
    }
  }
  p.set(x - 4 + frame * 3, y - 5, "white3");
}

function roseArch(p: Pix, x: number, y: number) {
  // the arch: two painted posts and a round top
  for (const px of [x - 11, x + 10]) {
    p.rect(px, y - 28, 2, 28, "sage3");
    p.vline(px + 1, y - 28, y, "sage2");
  }
  for (let a = Math.PI; a <= Math.PI * 2 + 0.01; a += 0.05) {
    const ax = Math.round(x + Math.cos(a) * 10.5);
    const ay = Math.round(y - 28 + Math.sin(a) * 10);
    p.set(ax, ay, "sage3");
    p.set(ax, ay + 1, "sage2");
  }
  outline(p);
  // roses climbing it: leaves along the posts and over the top, pink blooms
  const r = rng(x + y);
  for (let i = 0; i < 26; i += 1) {
    const t = i / 25;
    const a = Math.PI + t * Math.PI;
    const onTop = t > 0.15 && t < 0.85;
    const lx = onTop ? x + Math.cos(a) * 10.5 : t <= 0.15 ? x - 10 : x + 11;
    const ly = onTop ? y - 28 + Math.sin(a) * 10 : y - 4 - r() * 24;
    p.clump(lx + (r() - 0.5) * 2, ly, 2, 1.6, ["leaf1", "leaf2", "leaf3", "leaf4"], i + x);
    if (i % 3 === 0) {
      p.set(Math.round(lx), Math.round(ly) - 1, "rose3");
      p.set(Math.round(lx) + 1, Math.round(ly) - 1, "rose4");
      p.set(Math.round(lx), Math.round(ly), "rose2");
    }
  }
}

function mossyStones(p: Pix, x: number, y: number) {
  stone(p, x - 11, y - 5, 9, 5, ["stone1", "stone2", "stone3", "stone4"]);
  stone(p, x - 3, y - 7, 8, 7, ["stone1", "stone3", "stone4", "stone5"]);
  stone(p, x + 5, y - 4, 7, 4, ["stone1", "stone2", "stone3", "stone4"]);
  outline(p);
  for (const [mx, my, w] of [[-9, -5, 4], [-2, -7, 3], [6, -4, 2]]) {
    p.hline(x + mx, x + mx + w, y + my, "leaf3");
    p.set(x + mx + 1, y + my - 1, "leaf4");
  }
}

function birdhouse(p: Pix, x: number, y: number) {
  // the house: a little cottage of its own on a post
  const top = y - 24;
  p.rect(x - 4, top + 4, 9, 8, "plaster3");
  p.vline(x - 4, top + 4, top + 11, "plaster4");
  p.vline(x + 4, top + 4, top + 11, "plaster1");
  for (let i = 0; i < 5; i += 1) p.hline(x - 5 + i, x + 5 - i, top + 4 - i, i === 4 ? "wine3" : i % 2 ? "wine2" : "wine1");
  p.hline(x - 5, x + 5, top + 4, "wine1");
  p.rect(x - 1, top + 6, 2, 2, "ink0");
  p.set(x, top + 9, "wood3");
  p.rect(x - 1, top + 12, 3, 12, "wood3");
  p.vline(x - 1, top + 12, y - 1, "wood4");
  p.hline(x - 3, x + 3, y - 1, "wood2");
  outline(p);
}

function hare(p: Pix, x: number, y: number) {
  // a sitting hare in weathered stone, on a low plinth
  p.rect(x - 5, y - 3, 11, 3, "stone2");
  p.hline(x - 5, x + 5, y - 3, "stone4");
  p.ellipse(x, y - 7, 4, 4, (px, py, nx, ny) => (nx < -0.2 && ny < 0.2 ? "stone4" : nx > 0.5 ? "stone2" : "stone3"));
  p.ellipse(x + 3, y - 11, 2.5, 2.5, (px, py, nx) => (nx < 0 ? "stone4" : "stone3"));
  p.vline(x + 2, y - 16, y - 13, "stone4");
  p.vline(x + 4, y - 16, y - 13, "stone3");
  p.set(x + 4, y - 11, "ink1");
  p.set(x - 4, y - 6, "stone5");
  outline(p);
  p.set(x - 2, y - 4, "leaf3");
  p.set(x - 1, y - 4, "leaf4");
}

function picketFence(p: Pix, x: number, y: number) {
  const l = x - 21;
  const r = x + 21;
  p.hline(l, r, y - 9, "white2");
  p.hline(l, r, y - 4, "white2");
  p.hline(l, r, y - 3, "white0");
  for (let px = l; px <= r - 1; px += 4) {
    p.rect(px, y - 11, 2, 11, "white2");
    p.vline(px, y - 11, y - 1, "white3");
    p.set(px, y - 12, "white3");
    p.set(px + 1, y - 12, "white2");
    p.set(px + 1, y - 1, "white1");
  }
  outline(p);
}

function lilyPads(p: Pix, x: number, y: number) {
  const pads: [number, number, number][] = [[-7, -2, 4], [0, -3, 5], [7, -1, 3.5], [3, 0, 2.5]];
  for (const [dx, dy, r] of pads) {
    p.ellipse(x + dx, y + dy, r, r / 2, (px, py, nx, ny) => (nx > 0.1 && Math.abs(ny) < 0.35 && nx < 0.9 ? null : ny < -0.2 ? "leaf4" : "leaf3"));
    p.hline(x + dx - Math.round(r) + 1, x + dx + Math.round(r) - 2, y + dy + Math.ceil(r / 2), "water0");
  }
  p.set(x - 1, y - 5, "white3");
  p.set(x, y - 6, "white3");
  p.set(x + 1, y - 5, "white2");
  p.set(x, y - 5, "butter2");
}

function footbridge(p: Pix, x: number, y: number) {
  // planks over a low arch, with a rail on the far side
  for (let bx = x - 14; bx <= x + 14; bx += 1) {
    const t = (bx - x) / 14;
    const top = y - 4 - Math.round((1 - t * t) * 5);
    p.vline(bx, top, top + 2, bx % 3 === 0 ? "wood2" : "wood4");
    p.set(bx, top, "wood5");
    p.set(bx, top + 3, "wood1");
  }
  for (const px of [x - 12, x - 4, x + 4, x + 12]) {
    const t = (px - x) / 14;
    const top = y - 4 - Math.round((1 - t * t) * 5);
    p.vline(px, top - 5, top - 1, "wood3");
  }
  for (let bx = x - 12; bx <= x + 12; bx += 1) {
    const t = (bx - x) / 14;
    p.set(bx, y - 9 - Math.round((1 - t * t) * 5), "wood4");
  }
  outline(p);
}

function bistroTable(p: Pix, x: number, y: number) {
  // a round iron table (metal: slate)
  p.ellipse(x, y - 13, 8, 2.5, (px, py, nx, ny) => (ny < -0.2 ? (nx < 0 ? "slate3" : "slate2") : "slate1"));
  p.hline(x - 7, x + 7, y - 11, "slate0");
  p.rect(x - 1, y - 10, 2, 8, "slate2");
  p.vline(x - 1, y - 10, y - 3, "slate3");
  p.line(x - 1, y - 2, x - 5, y, "slate2");
  p.line(x, y - 2, x + 4, y, "slate1");
  outline(p);
}

function wickerChair(p: Pix, x: number, y: number) {
  // woven back and seat: two tones of cane in an over-under pattern
  const cane = (px: number, py: number) => ((px + py) % 2 ? "butter1" : "wood4");
  for (let py = y - 16; py <= y - 7; py += 1) {
    const t = (py - (y - 16)) / 9;
    const half = Math.round(4 + t * 2);
    for (let px = x - half; px <= x + half; px += 1) p.set(px, py, cane(px, py));
  }
  p.hline(x - 4, x + 4, y - 17, "butter2");
  for (let px = x - 6; px <= x + 6; px += 1) {
    p.set(px, y - 6, "butter2");
    p.set(px, y - 5, cane(px, y - 5));
  }
  p.hline(x - 6, x + 6, y - 4, "wood2");
  for (const lx of [x - 5, x + 5]) p.vline(lx, y - 3, y, "wood2");
  outline(p);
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
  return {
    id: meadowIds.place("pond"),
    layer: "ground",
    x: foot.x,
    y: foot.y,
    art: paint(null),
    animation: { arts: [0, 1, 2].map(paint), durations: [900, 900, 900], alternate: true },
  };
}

/* -------------------------------------------------------------- the cottage */

type CottageLook = { paint: (typeof PAINTS)["original"]; roof: boolean; chimney: boolean; windows: boolean };

function cottage(p: Pix, x0: number, x1: number, base: number, look: CottageLook) {
  const wallTop = base - 34;
  const left = x0 + 6;
  const right = x1 - 5;
  const [sh, sm, sl] = look.paint.shutter;
  const [dShade, dMid, dLight] = look.paint.door;
  // chimney, behind the roof
  p.rect(right - 20, wallTop - 46, 8, 16, "brick2");
  p.vline(right - 20, wallTop - 46, wallTop - 31, "brick3");
  p.vline(right - 13, wallTop - 46, wallTop - 31, "brick1");
  for (let y = wallTop - 44; y < wallTop - 31; y += 3) p.hline(right - 19, right - 14, y, "brick1");
  p.hline(right - 21, right - 12, wallTop - 47, "stone2");
  if (!look.chimney) {
    // soot down the stack, a brick gone, a twiggy nest on the pot
    for (let sy = wallTop - 46; sy < wallTop - 39; sy += 1) {
      for (let sx = right - 19; sx <= right - 14; sx += 1) if (bayer(sx, sy) < 0.55 - (sy - (wallTop - 46)) * 0.07) p.set(sx, sy, "brick1");
    }
    p.hline(right - 17, right - 16, wallTop - 37, "ink1");
    p.ellipse(right - 16, wallTop - 49, 4, 1.6, (x, y, nx, ny) => (ny < 0 ? (nx < 0 ? "wood3" : "wood2") : "wood1"));
    p.set(right - 20, wallTop - 50, "wood2");
    p.set(right - 11, wallTop - 50, "wood3");
  }
  // walls: limewash over stone, lit from the left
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
  // roof: slate courses under a lit ridge, overhanging the walls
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
  if (!look.roof) {
    // slates slipped (the laths show), and moss in the lower courses
    for (const [hx, hy] of [[left + 16, roofTop + 9], [right - 26, roofTop + 17], [left + 30, roofTop + 25]]) {
      p.rect(hx, hy, 4, 2, "wood1");
      p.hline(hx, hx + 3, hy + 2, "ink0");
      p.set(hx + 1, hy, "wood2");
    }
    const m = rng(19);
    for (let i = 0; i < 16; i += 1) {
      const mx = Math.round(left + 2 + m() * (right - left - 4));
      const my = Math.round(wallTop - 6 + m() * 6);
      p.set(mx, my, m() < 0.5 ? "leaf3" : "sage2");
      if (m() < 0.4) p.set(mx + 1, my, "leaf2");
    }
  }
  // door: the cottage's paint, a brass knob, a stone step
  const dx = Math.round((left + right) / 2) - 5;
  p.rect(dx - 1, base - 20, 12, 20, "plaster1");
  p.rect(dx, base - 19, 10, 19, dMid);
  p.vline(dx, base - 19, base - 1, dLight);
  p.vline(dx + 9, base - 19, base - 1, dShade);
  p.hline(dx, dx + 9, base - 19, dShade);
  for (const [ox, oy] of [[2, 16], [6, 16], [2, 8], [6, 8]]) p.rect(dx + ox, base - oy, 2, 5, dShade);
  p.set(dx + 8, base - 10, "gold4");
  stone(p, dx - 2, base, 14, 4, ["stone1", "stone3", "stone4", "stone5"]);
  // windows: lit panes at dusk, painted shutters, window boxes
  [left + 7, right - 19].forEach((wx, wi) => {
    p.rect(wx - 3, wallTop + 8, 3, 13, sm);
    p.rect(wx + 13, wallTop + 8, 3, 13, sh);
    p.vline(wx - 3, wallTop + 8, wallTop + 20, sl);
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
    if (!look.windows) {
      if (wi === 0) {
        // a crack across the upper left pane
        for (const [cx, cy] of [[1, 9], [2, 10], [3, 10], [4, 11], [4, 12], [5, 13]]) p.set(wx + cx, wallTop + cy, "white3");
      } else {
        // a board nailed across the other window
        for (let k = -1; k <= 13; k += 1) {
          const by = wallTop + 13 - Math.round(k / 4);
          p.set(wx + k, by, "wood4");
          p.set(wx + k, by + 1, "wood3");
          p.set(wx + k, by + 2, "wood1");
        }
        p.set(wx, wallTop + 14, "slate0");
        p.set(wx + 12, wallTop + 11, "slate0");
      }
    }
  });
  // a white climbing rose up the left corner
  for (let y = base - 2; y > wallTop - 2; y -= 1) {
    const x = left + 1 + Math.round(Math.sin(y / 3) * 1.4);
    p.set(x, y, "leaf2");
    if (y % 3 === 0) p.set(x + 1, y, "leaf3");
    if (y % 5 === 0) p.set(x - 1, y, "white3");
    if (y % 7 === 1) p.set(x + 1, y - 1, "white2");
  }
}

/* -------------------------------------------------------------- life */

const FIREFLIES: Mote[] = [
  { x: 250, y: 172, path: [[0, 0], [3, -2], [6, -1], [4, 2], [1, 1]], duration: 7, delay: 0, colour: "firefly1", halo: "firefly0" },
  { x: 330, y: 176, path: [[0, 0], [-3, -3], [-5, 0], [-2, 2]], duration: 9, delay: -3, colour: "firefly1", halo: "firefly0" },
  { x: 60, y: 136, path: [[0, 0], [2, -3], [5, -2], [3, 1]], duration: 8, delay: -5, colour: "firefly1", halo: "firefly0" },
  { x: 205, y: 150, path: [[0, 0], [-2, -2], [1, -4], [3, -1]], duration: 10, delay: -2, colour: "firefly1", halo: "firefly0" },
  { x: 128, y: 196, path: [[0, 0], [3, -1], [2, -4], [-1, -2]], duration: 8.5, delay: -6, colour: "firefly1", halo: "firefly0" },
];

/** Two butterflies over the beds by day, each a flicker of colour. */
const BUTTERFLIES: Mote[] = [
  { x: 70, y: 132, path: [[0, 0], [4, -3], [9, -1], [13, -4], [9, -6], [4, -4]], duration: 11, delay: -2, colour: "butter3", phases: ["day"] },
  { x: 196, y: 140, path: [[0, 0], [-4, -2], [-7, -5], [-3, -7], [1, -4]], duration: 9, delay: -5, colour: "white3", phases: ["day"] },
];

const STARS: [number, number, number][] = (() => {
  const r = rng(99);
  return Array.from({ length: 46 }, () => [Math.floor(r() * ART_W), Math.floor(r() * (HORIZON - 30)), r() < 0.15 ? 2 : 1] as [number, number, number]);
})();
