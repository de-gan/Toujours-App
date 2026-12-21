/**
 * PROTOTYPE C: the Heartwood in its Moonlit Grove (design review only).
 *
 * Same density, light and rules as the Meadow, but its own family: cooler,
 * silvered foliage (the `fey` ramp), deep shade, and light that belongs to
 * the place (veins in the bark, glow-caps, wisps), which only shows after
 * dark. The tree is the fifth stage, ancient: buttress roots, a hollow, a
 * great drooping limb, lanterns, a golden crown.
 */
import { lawn, mushrooms, shadow, sky, stone } from "@/features/world/pixel/kit";
import { placeAt, stateFrame } from "@/features/world/pixel/asset";
import { Pix, recolourNames, rng, type Mote, type Overlay } from "@/features/world/pixel/pix";
import { idx, type ColorName } from "@/features/world/pixel/palette";
import type { AssetBook } from "@/features/world/pixel/registry";
import type { StageScene as Scene } from "@/features/world/pixel/stage";

export const GW = 400;
export const GH = 225;
const TX = 200; // the trunk's centre
const BASE = 170; // where it meets the ground

const MOSS: Record<string, ColorName> = { fey1: "fey0", fey2: "fey1", fey3: "fey2", grass2: "grass1", grass3: "grass1", grass4: "grass2", grass1: "grass0" };

export function heartwood(book: AssetBook): Scene {
  const p = new Pix(GW, GH);
  const r = rng(5);
  const overlays: Overlay[] = [];

  /* sky glimpsed through the wood, then the wood itself, in three depths */
  sky(p, 0, 120);
  // the far wood: a pale, continuous wall of crowns, then two nearer rows, darker
  for (let x = 0; x < GW; x += 1) {
    const top = Math.round(54 + Math.sin(x / 13) * 5 + Math.sin(x / 5.3) * 2);
    for (let y = top; y < 122; y += 1) p.set(x, y, y < top + 2 ? "far0" : "far1");
  }
  for (let layer = 0; layer < 2; layer += 1) {
    const trunkTone: ColorName = layer ? "bark0" : "far2";
    const crownTones: ColorName[] = layer ? ["fey0", "fey1", "fey2"] : ["far2", "fey1", "fey1"];
    for (let i = 0; i < 12; i += 1) {
      const x = Math.round(((i + 0.3 * layer) / 11) * GW + (r() - 0.5) * 24);
      const top = 26 + layer * 16 + Math.round(r() * 18);
      const w = 3 + layer * 3 + Math.round(r() * 2);
      p.rect(x - w / 2, top + 14, w, 124 - top, trunkTone);
      if (layer) p.vline(Math.round(x - w / 2), top + 14, 122, "bark1");
      p.clump(x, top + 8, 16 + layer * 6 + r() * 8, 12 + layer * 4, crownTones, 400 + i + layer * 20);
    }
  }
  // undergrowth along the wood's foot: one dark band, a few lit tops
  for (let x = 0; x < GW; x += 6) p.clump(x, 118 + (x % 12 ? 0 : -2), 7, 5, ["fey0", "fey1", "fey2"], 600 + x);

  /* the ground: deep moss, a clearing lit where the crown opens */
  lawn(p, 0, 121, GW, GH, 61, ["fey2", "fey3", "grass3"]);
  // the clearing: one tone lighter where the crown opens, its edge broken by the moss
  const up = new Map<number, ColorName>([[idx("fey2"), "fey3"], [idx("fey3"), "grass3"], [idx("grass3"), "grass4"], [idx("grass2"), "grass3"]]);
  const wobble = rng(62);
  const edge = Array.from({ length: 24 }, () => 0.85 + wobble() * 0.3);
  for (let y = 150; y < GH; y += 1) {
    for (let x = 30; x < GW - 30; x += 1) {
      const a = Math.atan2(y - 192, x - TX);
      const d = Math.hypot((x - TX) / 150, (y - 192) / 36) / edge[Math.floor(((a + Math.PI) / (2 * Math.PI)) * 24) % 24];
      const to = d < 1 ? up.get(p.get(x, y)) : undefined;
      if (to) p.set(x, y, to);
    }
  }
  p.glow(TX, 192, 170, 0.7, "fey", 0.34);

  // stepping stones towards the tree
  for (const [x, y, w] of [[192, 220, 14], [204, 208, 12], [194, 198, 11], [206, 189, 10], [198, 181, 9]] as const) stone(p, x - w / 2, y, w, Math.round(w * 0.4), ["stone0", "stone2", "stone3", "stone4"]);

  /* the tree */
  shadow(p, TX + 24, BASE + 6, 120, 14, MOSS);
  roots(p);
  trunk(p);
  limbs(p);
  const canopyBox = crown(p);

  /* things that live here */
  // glow-caps in rings at the roots, and moon-lilies
  for (const [x, y] of [[128, 176], [146, 184], [262, 180], [281, 172], [236, 190], [112, 196], [300, 196]] as const) mushrooms(p, x, y, true);
  for (const [x, y] of [[90, 200], [104, 206], [318, 206], [330, 200], [160, 204], [248, 206], [60, 214], [352, 218]] as const) moonLily(p, x, y);
  ferns(p, 40, 190);
  ferns(p, 368, 186);
  ferns(p, 92, 178);
  // hanging lanterns on the great limb's cords
  for (const [x, top, len] of [[112, 92, 18], [148, 98, 12], [276, 96, 14], [318, 88, 22]] as const) hangingLantern(p, x, top, len);

  // the songbirds, before any overlay copies its frames (they would cover them)
  // the songbird (hand-finished in OpenPixel, art/world/creatures/songbird):
  // perched on the great limb's upper edge, mostly still, now and then a peck
  const bird = book.get("creatures", "songbird");
  if (!bird) throw new Error("The songbird is not loaded");
  const BIRD = stateFrame(bird, "idle");
  const BIRD_PECK = stateFrame(bird, "peck");
  const birdAt = placeAt(bird, 252, perch(GREAT_RIGHT, 252));
  const birdFrames = [BIRD, BIRD, BIRD, BIRD_PECK, BIRD, BIRD_PECK, BIRD, BIRD].map((s) => {
    const f = p.crop(birdAt.x, birdAt.y, bird.w, bird.h);
    f.sprite(s, 0, 0);
    return f;
  });
  p.sprite(BIRD, birdAt.x, birdAt.y);
  overlays.push({ id: "bird", x: birdAt.x, y: birdAt.y, frames: birdFrames, duration: 6 });
  // a second, white, on the left limb, facing the other way, still
  const white = placeAt(bird, 150, perch(GREAT_LEFT, 150), true);
  p.sprite(recolourNames(BIRD, { blue1: "white1", blue2: "white2", blue3: "white3", cream0: "cream1" }), white.x, white.y, true);

  /* overlays: the crown breathing, the veins' slow light, a bird on the low limb */
  const cb = canopyBox;
  const still = p.crop(cb.x, cb.y, cb.w, cb.h);
  const breathe = [0, 1].map((k) => {
    const f = still.crop(0, 0, still.w, still.h);
    const rr = rng(70 + k);
    for (let i = 0; i < 70; i += 1) {
      const x = Math.floor(rr() * f.w);
      const y = Math.floor(rr() * f.h);
      const c = f.get(x, y);
      if (c === IDX.fey4) f.set(x, y, k ? "fey5" : "fey3");
      if (c === IDX.fey3 && k) f.set(x, y, "fey4");
      if (c === IDX.gold3) f.set(x, y, k ? "gold4" : "gold2");
    }
    return f;
  });
  overlays.push({ id: "canopy", x: cb.x, y: cb.y, frames: breathe, duration: 5, alternate: true });

  const veinBox = { x: TX - 34, y: 84, w: 68, h: 92 };
  const veinFrames = [0, 1].map((k) => {
    const f = p.crop(veinBox.x, veinBox.y, veinBox.w, veinBox.h);
    if (k) for (let i = 0; i < f.c.length; i += 1) if (f.c[i] === IDX.vein0) f.c[i] = IDX.vein1;
    return f;
  });
  overlays.push({ id: "veins", x: veinBox.x, y: veinBox.y, frames: veinFrames, duration: 6, alternate: true, phases: ["evening", "night"] });

  const wisp = (x: number, y: number, path: [number, number][], duration: number, delay: number): Mote => ({ x, y, path, duration, delay, colour: "wisp2", phases: ["evening", "night"] });
  const motes: Mote[] = [
    wisp(170, 150, [[0, 0], [4, -3], [8, -2], [6, 3], [2, 2]], 9, 0),
    wisp(236, 140, [[0, 0], [-3, -4], [-6, -1], [-3, 2]], 11, -4),
    wisp(120, 166, [[0, 0], [3, -3], [6, -1], [2, 1]], 10, -2),
    wisp(290, 160, [[0, 0], [-2, -4], [2, -6], [4, -2]], 12, -7),
    wisp(206, 120, [[0, 0], [3, -2], [1, -5], [-2, -2]], 8, -3),
    { x: 70, y: 186, path: [[0, 0], [3, -2], [5, 0], [2, 2]], duration: 8, delay: -1, colour: "firefly1" },
    { x: 340, y: 176, path: [[0, 0], [-3, -2], [-4, 2], [-1, 1]], duration: 9, delay: -5, colour: "firefly1" },
  ];
  const stars: [number, number, number][] = Array.from({ length: 40 }, () => [Math.floor(r() * GW), Math.floor(r() * 60), r() < 0.12 ? 2 : 1]);
  return { base: p, overlays, motes, stars, moon: { x: 352, y: 22 } };
}

const IDX = { fey3: idx("fey3"), fey4: idx("fey4"), gold3: idx("gold3"), vein0: idx("vein0"), vein1: idx("vein1") };

/* ------------------------------------------------------------- the tree */

const BARK: ColorName[] = ["bark0", "bark1", "bark2", "bark3", "bark4", "bark5"];

type Limb = readonly [ax: number, ay: number, bx: number, by: number, w0: number, w1: number, bend: number];
/** The great drooping limbs, low on each side: where the birds perch. */
const GREAT_LEFT: Limb = [TX - 16, 112, TX - 104, 86, 7, 2, 8];
const GREAT_RIGHT: Limb = [TX + 16, 106, TX + 112, 82, 6, 2, -8];

/** Every pixel a limb covers, with its distance across (the same walk draws it and finds its top). */
function limbPixels([ax, ay, bx, by, w0, w1, bend]: Limb, visit: (x: number, y: number, k: number, w: number, facing: number) => void) {
  const len = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(len * 1.5);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const curve = Math.sin(t * Math.PI) * bend;
    const cx = ax + (bx - ax) * t + nx * curve;
    const cy = ay + (by - ay) * t + ny * curve;
    const w = w0 + (w1 - w0) * t;
    for (let k = -w; k <= w; k += 0.5) {
      // which side faces the light (upper left)?
      visit(Math.round(cx + nx * k), Math.round(cy + ny * k), k, w, (nx * -0.6 + ny * -0.8) * Math.sign(k || 1));
    }
  }
}

/** The top of a limb in a column: where a creature's feet go. */
function perch(l: Limb, x: number): number {
  let top = Infinity;
  limbPixels(l, (px, py) => { if (px === x) top = Math.min(top, py); });
  return top;
}

/** A tapered limb (or root) from a to b, shaded across its width, lit from the upper left. */
function limb(p: Pix, ax: number, ay: number, bx: number, by: number, w0: number, w1: number, bend = 0) {
  limbPixels([ax, ay, bx, by, w0, w1, bend], (x, y, k, w, facing) => {
    const across = Math.abs(k) / Math.max(w, 0.5);
    let tone = facing > 0.2 ? (across > 0.55 ? 4 : 3) : across > 0.6 ? 1 : 2;
    if (across > 0.92) tone = facing > 0.2 ? 3 : 0;
    p.set(x, y, BARK[tone]);
  });
}

function roots(p: Pix) {
  const spread: [number, number, number, number, number][] = [
    [-32, -10, -84, 10, 11], [-24, -2, -52, 20, 9], [30, -10, 86, 8, 11], [22, -2, 56, 18, 9],
  ];
  for (const [sx, sy, ex, ey, w] of spread) limb(p, TX + sx, BASE - 6 + sy, TX + ex, BASE + ey - 6, w, 2, sx < 0 ? 5 : -5);
  // where each root dives into the moss, a lip of earth and moss over it
  for (const [, , ex, ey] of spread) {
    const x = TX + ex;
    const y = BASE + ey - 6;
    p.ellipse(x, y + 1, 4, 2, (px, py, nx, ny) => (ny < 0 ? "fey4" : "fey2"));
  }
  // an arch where a root lifts off the ground
  for (let x = -66; x <= -52; x += 1) {
    const y = BASE + 6 - Math.round(Math.sin(((x + 66) / 14) * Math.PI) * 4);
    for (let k = 1; k < 3; k += 1) p.set(TX + x, y + k, "ink1");
  }
}

function trunk(p: Pix) {
  // the great trunk: wide at the foot, narrowing, twisting slightly
  for (let y = 80; y <= BASE; y += 1) {
    const t = (y - 80) / (BASE - 80);
    const half = 18 + t * t * 20;
    const lean = Math.sin(t * 2.2) * 3;
    for (let x = Math.round(TX - half + lean); x <= Math.round(TX + half + lean); x += 1) {
      const u = (x - (TX - half + lean)) / (2 * half);
      // grooves of old bark run up the trunk
      const groove = Math.abs(Math.sin(u * 19 + y * 0.05)) < 0.16;
      let tone = u < 0.16 ? 4 : u < 0.45 ? 3 : u < 0.78 ? 2 : u < 0.93 ? 1 : 0;
      if (groove) tone = Math.max(0, tone - 2);
      if (u < 0.04) tone = 1;
      p.set(x, y, BARK[tone]);
    }
  }
  // the hollow: dark, a faint light far inside
  p.ellipse(TX + 6, 140, 7, 10, (x, y, nx, ny) => (ny < -0.75 ? "bark1" : Math.hypot(nx, ny + 0.2) < 0.45 ? "ink1" : "ink0"));
  p.ellipse(TX + 6, 144, 2, 3, "wisp0");
  p.hline(TX, TX + 12, 151, "bark4");
  p.glow(TX + 6, 144, 16, 0.6, "fey");
  // veins of light in the bark (bark-coloured by day)
  const veins: [number, number][][] = [
    [[TX - 10, BASE - 2], [TX - 8, 150], [TX - 12, 132], [TX - 9, 112], [TX - 14, 92]],
    [[TX + 16, BASE - 4], [TX + 18, 158], [TX + 22, 130], [TX + 16, 108], [TX + 20, 90]],
    [[TX - 2, 128], [TX + 2, 116], [TX - 1, 100]],
  ];
  for (const v of veins) {
    for (let i = 0; i < v.length - 1; i += 1) p.line(v[i][0], v[i][1], v[i + 1][0], v[i + 1][1], "vein0");
    for (const [x, y] of v) p.glow(x, y, 22, 0.8, "fey");
  }
  // moss on the roots' tops
  for (let x = TX - 44; x < TX + 44; x += 1) {
    if ((x * 7) % 5 > 2) continue;
    const y = BASE - 2 - Math.round(Math.abs(Math.sin(x / 7)) * 2);
    p.set(x, y, "fey4");
    p.set(x, y + 1, "fey3");
  }
}

function limbs(p: Pix) {
  // up into the crown
  limb(p, TX - 8, 96, TX - 64, 52, 9, 3, -6);
  limb(p, TX + 8, 94, TX + 70, 46, 9, 3, 6);
  limb(p, TX - 2, 88, TX - 12, 30, 8, 3, 4);
  limb(p, TX + 4, 88, TX + 26, 26, 7, 2, -4);
  // the great drooping limb, low to the left, and its twin to the right
  limb(p, ...GREAT_LEFT);
  limb(p, TX - 104, 86, TX - 128, 96, 2, 1, -2);
  limb(p, ...GREAT_RIGHT);
  limb(p, TX + 112, 82, TX + 130, 92, 2, 1, 2);
}

/** The crown: wide, layered clumps in the fey ramp, with a few golden leaves and hanging fronds. */
function crown(p: Pix) {
  const r = rng(77);
  const clumps: [number, number, number, number][] = [
    [-130, 66, 30, 18], [130, 62, 30, 18], [-96, 44, 40, 24], [96, 40, 40, 24], [-50, 30, 44, 26], [50, 28, 44, 26], [0, 22, 48, 26],
    [-118, 74, 22, 12], [118, 70, 22, 12], [-70, 54, 34, 18], [70, 52, 34, 18], [-20, 48, 34, 18], [24, 46, 34, 18], [0, 10, 34, 16],
  ];
  clumps.forEach(([dx, cy, rx, ry], i) => {
    const front = i >= 7;
    p.clump(TX + dx, cy, rx, ry, front ? ["fey1", "fey2", "fey3", "fey4", "fey5"] : ["fey0", "fey1", "fey2", "fey3", "fey4"], 900 + i);
  });
  // leaf clusters: small bright marks on the lit sides, never single-pixel noise
  for (let i = 0; i < 220; i += 1) {
    const x = Math.round(TX - 150 + r() * 300);
    const y = Math.round(r() * 86);
    const c = p.get(x, y);
    if (c !== IDX.fey3 && c !== IDX.fey4) continue;
    p.set(x, y, "fey5");
    p.set(x + 1, y, "fey4");
    p.set(x, y + 1, "fey3");
  }
  // the golden crown: a scatter of gold leaves at the top
  for (let i = 0; i < 60; i += 1) {
    const x = Math.round(TX - 70 + r() * 140);
    const y = Math.round(4 + r() * 34);
    if (p.get(x, y) === 0 || !NAMES_FEY.has(p.get(x, y))) continue;
    p.set(x, y, r() < 0.5 ? "gold3" : "gold4");
    if (r() < 0.4) p.set(x + 1, y + 1, "gold2");
  }
  // hanging fronds below the lower clumps
  for (let i = 0; i < 46; i += 1) {
    const x = Math.round(TX - 150 + r() * 300);
    if (Math.abs(x - TX) < 40) continue;
    let y = 90;
    while (y > 30 && !NAMES_FEY.has(p.get(x, y))) y -= 1;
    if (y <= 30) continue;
    const len = 4 + Math.round(r() * 12);
    for (let k = 1; k <= len; k += 1) p.set(x + (k > len * 0.6 ? 1 : 0), y + k, k === len ? "fey4" : k % 2 ? "fey3" : "fey2");
  }
  for (const [x, y] of [[TX - 86, 72], [TX - 40, 64], [TX + 46, 60], [TX + 92, 70], [TX - 4, 54]] as const) {
    p.set(x, y, "wisp2");
    p.set(x - 1, y, "wisp1");
    p.set(x + 1, y, "wisp1");
    p.set(x, y - 1, "wisp1");
    p.set(x, y + 1, "wisp0");
    p.glow(x, y, 20, 0.85, "fey");
  }
  return { x: TX - 164, y: 0, w: 328, h: 96 };
}

const NAMES_FEY = new Set([0, 1, 2, 3, 4, 5].map((i) => idx(`fey${i}`)));

/* ---------------------------------------------------------- the details */

function moonLily(p: Pix, x: number, y: number) {
  p.line(x, y, x - 1, y - 5, "fey3");
  p.line(x + 2, y, x + 3, y - 3, "fey4");
  p.set(x - 2, y - 7, "white2");
  p.set(x - 1, y - 7, "white3");
  p.set(x, y - 7, "white2");
  p.set(x - 1, y - 8, "lilac4");
  p.set(x - 1, y - 6, "wisp1");
  p.set(x + 3, y - 5, "lilac3");
  p.set(x + 3, y - 4, "lilac2");
}

function ferns(p: Pix, cx: number, base: number) {
  for (let i = -3; i <= 3; i += 1) {
    const len = 10 - Math.abs(i);
    for (let k = 0; k < len; k += 1) {
      const x = Math.round(cx + i * k * 0.5);
      const y = Math.round(base - k + (k * k) / (len * 1.8));
      p.set(x, y, k % 2 ? "fey3" : "fey4");
      if (k % 2 === 0 && k > 1) p.set(x + Math.sign(i || 1), y + 1, "fey2");
    }
  }
}

function hangingLantern(p: Pix, x: number, top: number, len: number) {
  p.vline(x, top, top + len, "ink2");
  const y = top + len + 1;
  p.hline(x - 2, x + 2, y, "gold1");
  p.rect(x - 2, y + 1, 5, 5, "gold1");
  p.rect(x - 1, y + 1, 3, 4, "lamp1");
  p.set(x - 1, y + 1, "lamp2");
  p.hline(x - 1, x + 1, y + 6, "gold1");
  p.set(x, y + 7, "gold2");
  p.glow(x, y + 3, 34, 1.1, "warm");
}
