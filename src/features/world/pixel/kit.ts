/**
 * Our Little World in pixel art: the generators (docs/PIXEL_ART_STYLE_GUIDE.md §7, §16).
 *
 * Code-made art (P-6): terrain, foliage, trees, textures and the small
 * stock pieces not yet hand-finished. Terrain generators paint straight into
 * a scene's base; things that stand are drawn by the compositor as
 * drawables (scene.ts), which calls these into their own little buffers.
 *
 * One light (upper left), one density (1 art pixel = 4 scene units of
 * scene/meadow.ts), one outline rule (dark coloured outlines on objects that
 * stand up; none on ground and foliage interiors), one shadow rule (a
 * darker patch of the ground, down and to the right).
 */
import { idx as p_idx, type ColorName } from "./palette";
import { Pix, bayer, ramp, rng, type Sprite } from "./pix";

/* ----------------------------------------------------------- the sprites */

/** A rose in bloom, 5 × 5. Colours: a (shade) … d (light). */
export const ROSE: Sprite = {
  rows: [".cdc.", "cdbcb", "cbdab", "bcbaa", ".aa.."],
  key: { a: "blue1", b: "blue2", c: "blue3", d: "blue4" },
};
export const ROSE_BLUE = ROSE;
export const ROSE_WHITE: Sprite = { rows: ROSE.rows, key: { a: "white0", b: "white1", c: "white2", d: "white3" } };
export const ROSE_BUD: Sprite = { rows: [".c.", "bcb", ".a."], key: { a: "leaf2", b: "blue2", c: "blue3" } };
export const ROSE_BUD_WHITE: Sprite = { rows: ROSE_BUD.rows, key: { a: "leaf2", b: "white1", c: "white2" } };

/** A tulip's cup, 5 × 5. */
export const TULIP: Sprite = {
  rows: [".b.c.", "bbcdc", "abccb", "abbba", ".aaa."],
  key: { a: "rose0", b: "rose1", c: "rose2", d: "rose3" },
};
export type TulipColour = "rose" | "wine" | "butter" | "lilac" | "white";
export const tulipIn = (colour: TulipColour): Sprite => {
  const k = {
    wine: { a: "wine1", b: "wine2", c: "wine3", d: "wine4" },
    rose: { a: "rose0", b: "rose1", c: "rose2", d: "rose3" },
    butter: { a: "butter0", b: "butter1", c: "butter2", d: "butter3" },
    lilac: { a: "lilac1", b: "lilac2", c: "lilac3", d: "lilac4" },
    white: { a: "white0", b: "white1", c: "white2", d: "white3" },
  }[colour];
  return { rows: TULIP.rows, key: k };
};

export const DAISY: Sprite = { rows: [".w.", "wyw", ".w."], key: { w: "white3", y: "butter2" } };

/* ------------------------------------------------------------- the ground */

/** Broad grass: three bands from slow noise, dithered at their edges, then sparse tufts. */
export function lawn(p: Pix, x0: number, y0: number, x1: number, y1: number, seed: number, tones: ColorName[] = ["grass2", "grass3", "grass4"]) {
  const r = rng(seed);
  const n = (() => {
    const a = noiseField(seed);
    return (x: number, y: number) => a(x / 46, y / 20) * 0.75 + a(x / 15 + 40, y / 7) * 0.25;
  })();
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const v = n(x, y) + (bayer(x, y) - 0.5) * 0.05;
      p.set(x, y, v < 0.4 ? tones[0] : v < 0.66 ? tones[1] : tones[2]);
    }
  }
  // tufts: a little V of a darker and a lighter blade
  const count = Math.round(((x1 - x0) * (y1 - y0)) / 70);
  for (let i = 0; i < count; i += 1) {
    const x = Math.floor(x0 + r() * (x1 - x0));
    const y = Math.floor(y0 + 2 + r() * (y1 - y0 - 2));
    tuft(p, x, y, r() < 0.5);
  }
}

export function tuft(p: Pix, x: number, y: number, light: boolean) {
  p.set(x, y, "grass1");
  p.set(x + 2, y, "grass1");
  p.set(x + 1, y, "grass2");
  p.set(x, y - 1, light ? "grass4" : "grass3");
  p.set(x + 2, y - 1, light ? "grass5" : "grass4");
}

function noiseField(seed: number) {
  const r = rng(seed);
  const grid = new Map<string, number>();
  const at = (i: number, j: number) => {
    const k = `${i},${j}`;
    let v = grid.get(k);
    if (v == null) {
      v = r();
      grid.set(k, v);
    }
    return v;
  };
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = s(x - i);
    const fy = s(y - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** A soft shadow on the ground: the ground's colours stepped one darker. */
export function shadow(p: Pix, cx: number, cy: number, rx: number, ry: number, steps: Record<string, ColorName>) {
  const map = new Map(Object.entries(steps).map(([a, b]) => [p_idx(a), b]));
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      if (d > 1) continue;
      if (d > 0.7 && bayer(x, y) < (d - 0.7) / 0.3) continue;
      const to = map.get(p.get(x, y));
      if (to) p.set(x, y, to);
    }
  }
}


/**
 * The outline rule (guide §8): a closed 1 px ring in `ink1` around what
 * stands and can be placed or touched. Call it last, on the piece's own
 * buffer (never on a scene), with a pixel of room on every side.
 */
export function outline(p: Pix, colour: ColorName = "ink1") {
  const ring: number[] = [];
  for (let y = 0; y < p.h; y += 1) {
    for (let x = 0; x < p.w; x += 1) {
      if (p.get(x, y)) continue;
      if (p.get(x - 1, y) || p.get(x + 1, y) || p.get(x, y - 1) || p.get(x, y + 1)) ring.push(x, y);
    }
  }
  for (let i = 0; i < ring.length; i += 2) p.set(ring[i], ring[i + 1], colour);
}

export const GRASS_SHADE: Record<string, ColorName> = {
  grass1: "grass0", grass2: "grass1", grass3: "grass1", grass4: "grass2", grass5: "grass3",
  stone2: "stone1", stone3: "stone2", stone4: "stone3", stone5: "stone4", stone1: "stone0",
  soil2: "soil1", soil3: "soil2", soil1: "soil0",
};

/** Flagstones along a list of points, with grass showing between them. */
export function flagstones(p: Pix, points: [number, number][], width: number, seed: number) {
  const r = rng(seed);
  // the path's bed: a worn, paler earth
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    for (let t = 0; t <= len; t += 1) {
      const x = ax + ((bx - ax) * t) / len;
      const y = ay + ((by - ay) * t) / len;
      const w = width * (0.75 + (y / 225) * 0.45);
      p.ellipse(x, y, w / 2 + 1, w / 4 + 1, (px, py, nx, ny) => (Math.hypot(nx, ny) > 0.82 && bayer(px, py) > 0.5 ? null : "grass2"));
    }
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    for (let t = 0; t < len; t += 0) {
      const x = ax + ((bx - ax) * t) / len;
      const y = ay + ((by - ay) * t) / len;
      const near = 0.75 + (y / 225) * 0.45;
      const w = width * near;
      const sw = Math.round((5 + r() * 3) * near);
      const sh = Math.max(2, Math.round(sw * 0.45));
      const ox = Math.round((r() - 0.5) * (w - sw));
      stone(p, Math.round(x + ox - sw / 2), Math.round(y - sh / 2), sw, sh);
      if (w > 10 && r() < 0.8) {
        const sw2 = Math.round((4 + r() * 3) * near);
        stone(p, Math.round(x + ox + (ox > 0 ? -sw - 1 : sw / 2 + 1)), Math.round(y - sh / 2 + 1), sw2, Math.max(2, sh - 1));
      }
      t += sh + 1.6;
    }
  }
}

/** One flat stone: a lit top edge, a shaded bottom edge. */
export function stone(p: Pix, x: number, y: number, w: number, h: number, tones: ColorName[] = ["stone1", "stone3", "stone4", "stone5"]) {
  p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, (px, py, nx, ny) => {
    if (ny > 0.45) return tones[0];
    if (ny < -0.35 && nx < 0.4) return tones[3];
    return tones[1 + (nx + ny < -0.2 ? 1 : 0)];
  });
}

/* ------------------------------------------------------------- the plants */

/** Leaves at a plant's foot: a low mound of two or three greens. */
export function foliage(p: Pix, cx: number, base: number, w: number, h: number, seed: number, tones = ramp("leaf", 1, 4)) {
  p.clump(cx, base - h / 2, w / 2, h / 2, tones, seed);
}

/** A rose bush in its slot: a leafy mound with blooms and buds on it. */
export function roseBush(p: Pix, cx: number, base: number, white: boolean, seed: number, size = 1) {
  const r = rng(seed);
  const w = Math.round(15 * size);
  const h = Math.round(13 * size);
  shadow(p, cx + 3, base, w / 2 + 1, 2.5, { ...GRASS_SHADE, soil2: "soil0", soil3: "soil1" });
  p.clump(cx, base - h / 2, w / 2, h / 2, ["leaf0", "leaf1", "leaf2", "leaf3", "leaf4"], seed);
  // a few leaf points breaking the outline
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI + r() * Math.PI;
    p.set(Math.round(cx + Math.cos(a) * (w / 2 + 0.5)), Math.round(base - h / 2 + Math.sin(a) * (h / 2 + 0.5)), r() < 0.5 ? "leaf3" : "leaf2");
  }
  const bloom = white ? ROSE_WHITE : ROSE_BLUE;
  const bud = white ? ROSE_BUD_WHITE : ROSE_BUD;
  const spots: [number, number][] = [[-4, -10], [2, -12], [-1, -6], [4, -7], [-6, -4]];
  spots.forEach(([dx, dy], i) => {
    const sx = Math.round(cx + dx * size - 2);
    const sy = Math.round(base + dy * size - 2);
    if (i === 4) p.sprite(bud, sx + 1, sy + 1);
    else p.sprite(bloom, sx, sy, i % 2 === 1);
  });
}

/** A clutch of tulips: straight stems, two leaves, a cup each. */
export function tulips(p: Pix, cx: number, base: number, colour: TulipColour, seed: number, lean = 0) {
  const r = rng(seed);
  shadow(p, cx + 3, base, 7, 2, { ...GRASS_SHADE, soil2: "soil0", soil3: "soil1" });
  const heads = [-4, 0, 4];
  heads.forEach((dx, i) => {
    const hgt = 14 + Math.round(r() * 5) - (i === 1 ? -2 : 0);
    const x = cx + dx;
    p.line(x, base - 1, x + lean, base - hgt + 3, "leaf2");
    if (i !== 1) p.set(x + 1, base - Math.round(hgt / 2), "leaf3");
    p.sprite(tulipIn(colour), x - 2 + lean, base - hgt - 1);
  });
  // leaves: long blades, lit on their upper side
  p.line(cx - 6, base - 6, cx - 3, base - 1, "leaf3");
  p.line(cx - 5, base - 7, cx - 2, base - 1, "leaf2");
  p.line(cx + 6, base - 7, cx + 3, base - 1, "leaf2");
  p.line(cx + 7, base - 6, cx + 4, base - 1, "leaf1");
  p.line(cx - 1, base - 4, cx, base - 1, "leaf3");
}

/** Lavender: a grey-green clump with spikes of violet. */
export function lavender(p: Pix, cx: number, base: number, seed: number) {
  const r = rng(seed);
  shadow(p, cx + 3, base, 7, 2, { ...GRASS_SHADE, soil2: "soil0", soil3: "soil1" });
  p.clump(cx, base - 4, 7, 4, ["sage0", "sage1", "sage2", "sage3"], seed);
  for (let i = -5; i <= 5; i += 2) {
    const h = 10 + Math.round(r() * 5) - Math.abs(i);
    const x = cx + i;
    const tip = base - 6 - h;
    p.line(x, base - 6, x + Math.sign(i) * (Math.abs(i) > 3 ? 1 : 0), tip + 4, "sage2");
    for (let j = 0; j < 5; j += 1) p.set(x + Math.sign(i) * (Math.abs(i) > 3 ? 1 : 0), tip + j, j === 0 ? "lilac3" : j % 2 ? "lilac2" : "lilac1");
  }
}

/** A drift of daisies in the grass. */
export function daisies(p: Pix, cx: number, base: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < 6; i += 1) {
    const x = Math.round(cx + (r() - 0.5) * 14);
    const y = Math.round(base - 2 - r() * 6);
    p.line(x, y + 1, x, y + 3, "leaf3");
    p.sprite(DAISY, x - 1, y - 1);
  }
}

/** A round shrub (box, hydrangea): one clump or a few, optionally flowering. */
export function shrub(p: Pix, cx: number, base: number, w: number, h: number, seed: number, flowers?: ColorName[]) {
  const r = rng(seed);
  shadow(p, cx + w * 0.25, base, w * 0.55, 3, GRASS_SHADE);
  p.clump(cx - w * 0.18, base - h * 0.45, w * 0.34, h * 0.42, ["leaf0", "leaf1", "leaf2", "leaf3"], seed);
  p.clump(cx + w * 0.16, base - h * 0.42, w * 0.36, h * 0.42, ["leaf0", "leaf1", "leaf2", "leaf3"], seed + 1);
  p.clump(cx - w * 0.02, base - h * 0.62, w * 0.36, h * 0.38, ["leaf1", "leaf2", "leaf3", "leaf4", "leaf5"], seed + 2);
  if (flowers) {
    for (let i = 0; i < Math.round(w / 3); i += 1) {
      const x = Math.round(cx + (r() - 0.55) * w * 0.75);
      const y = Math.round(base - h * 0.35 - r() * h * 0.55);
      if (p.get(x, y) === 0) continue;
      // a hydrangea head: four pixels, lit at its top left
      p.set(x, y, flowers[2]);
      p.set(x + 1, y, flowers[1]);
      p.set(x, y + 1, flowers[1]);
      p.set(x + 1, y + 1, flowers[0]);
    }
  }
}

/** A tree: a trunk with two limbs into a crown of shaded clumps. */
export function tree(p: Pix, cx: number, base: number, w: number, h: number, seed: number, opts: { crown?: ColorName[]; bark?: ColorName[]; blossom?: ColorName[] } = {}) {
  const r = rng(seed);
  const crown = opts.crown ?? ["leaf0", "leaf1", "leaf2", "leaf3", "leaf4"];
  const bark = opts.bark ?? ["bark1", "bark2", "bark3", "bark4"];
  shadow(p, cx + w * 0.22, base, w * 0.5, Math.max(3, w * 0.12), GRASS_SHADE);
  const trunkH = Math.round(h * 0.42);
  const tw = Math.max(2, Math.round(w * 0.1));
  // trunk with a lit left edge, a root flare
  for (let y = base - trunkH; y <= base; y += 1) {
    const flare = y > base - 3 ? base - y < 1 ? 2 : 1 : 0;
    for (let x = cx - tw - flare; x <= cx + tw + flare; x += 1) {
      const t = (x - (cx - tw - flare)) / (2 * (tw + flare));
      p.set(x, y, t < 0.25 ? bark[3] : t < 0.6 ? bark[2] : t < 0.85 ? bark[1] : bark[0]);
    }
  }
  p.line(cx, base - trunkH + 2, cx - w * 0.22, base - trunkH - h * 0.12, bark[1]);
  p.line(cx + 1, base - trunkH + 2, cx + w * 0.24, base - trunkH - h * 0.14, bark[0]);
  // crown: back clumps darker, front clumps lit
  const cy = base - trunkH - h * 0.22;
  const clumps: [number, number, number, number][] = [
    [-0.28, 0.05, 0.3, 0.26], [0.28, 0.06, 0.3, 0.26], [0, -0.16, 0.36, 0.3],
    [-0.22, -0.06, 0.27, 0.24], [0.2, -0.08, 0.28, 0.24], [0.02, 0.1, 0.32, 0.22],
  ];
  clumps.forEach(([dx, dy, rx, ry], i) => {
    const tones = i < 3 ? crown.slice(0, 4) : crown.slice(1);
    p.clump(cx + dx * w, cy + dy * h, rx * w, ry * h, tones, seed + i * 7);
  });
  if (opts.blossom) {
    for (let i = 0; i < Math.round(w * 0.9); i += 1) {
      const x = Math.round(cx + (r() - 0.5) * w * 0.9);
      const y = Math.round(cy + (r() - 0.6) * h * 0.5);
      if (p.get(x, y) === 0) continue;
      p.set(x, y, opts.blossom[r() < 0.4 ? 1 : 0]);
      if (r() < 0.35) p.set(x + 1, y, opts.blossom[2] ?? opts.blossom[1]);
    }
  }
}

/* ----------------------------------------------------------- the objects */

/** A garden bench, front on: wooden slats on dark iron ends. 22 × 12. */
export function bench(p: Pix, x: number, base: number) {
  shadow(p, x + 13, base, 13, 3, GRASS_SHADE);
  // iron ends
  for (const ex of [x + 1, x + 19]) {
    p.vline(ex, base - 11, base, "slate0");
    p.vline(ex + 1, base - 11, base - 1, "slate1");
    p.set(ex - 1, base, "slate0");
    p.set(ex + 2, base, "slate0");
  }
  // back slats
  p.hline(x + 2, x + 19, base - 11, "wood4");
  p.hline(x + 2, x + 19, base - 10, "wood3");
  p.hline(x + 2, x + 19, base - 8, "wood4");
  p.hline(x + 2, x + 19, base - 7, "wood2");
  // seat: lit top, dark front edge
  p.hline(x + 1, x + 20, base - 5, "wood5");
  p.hline(x + 1, x + 20, base - 4, "wood4");
  p.hline(x + 1, x + 20, base - 3, "wood2");
  p.hline(x + 2, x + 19, base - 2, "wood1");
  p.set(x, base - 4, "wood1");
  p.set(x + 21, base - 4, "wood1");
}

/** A watering can, side on. 9 × 6. */
export function wateringCan(p: Pix, x: number, base: number) {
  shadow(p, x + 5, base, 5, 1.5, GRASS_SHADE);
  p.rect(x + 2, base - 5, 5, 5, "sage2");
  p.vline(x + 2, base - 5, base - 1, "sage3");
  p.hline(x + 2, x + 6, base, "sage0");
  p.line(x + 7, base - 3, x + 9, base - 6, "sage1");
  p.set(x + 9, base - 6, "sage3");
  p.hline(x + 3, x + 5, base - 7, "sage1");
  p.set(x + 2, base - 6, "sage1");
  p.set(x + 6, base - 6, "sage1");
  p.vline(x + 1, base - 4, base - 2, "sage1");
}

/** Mushrooms: two caps. Set `glow` for the Grove's own. */
export function mushrooms(p: Pix, x: number, base: number, glow = false) {
  const cap = glow ? ["wisp0", "wisp1", "wisp2"] : ["rose1", "rose2", "cream1"];
  p.vline(x + 1, base - 2, base, "cream0");
  p.hline(x, x + 2, base - 3, cap[1]);
  p.set(x + 1, base - 4, cap[2]);
  p.set(x + 2, base - 3, cap[0]);
  p.vline(x + 5, base - 1, base, "cream0");
  p.hline(x + 4, x + 6, base - 2, cap[1]);
  p.set(x + 4, base - 2, cap[2]);
  if (glow) p.glow(x + 3, base - 2, 9, 0.75, "fey");
}

/** A garden bed: soil, a row of edging stones at the front. */
export function bed(p: Pix, x0: number, y0: number, x1: number, y1: number, seed: number) {
  const r = rng(seed);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = (x1 - x0) / 2;
  const ry = (y1 - y0) / 2;
  p.ellipse(cx, cy + 1, rx + 1, ry + 1, "grass1");
  p.ellipse(cx, cy, rx, ry, (x, y, nx, ny) => {
    if (ny < -0.55) return "soil1";
    const v = bayer(x, y);
    return ny > 0.4 ? "soil2" : v < 0.12 ? "soil3" : "soil2";
  });
  // raked furrows
  for (let x = Math.ceil(x0 + 4); x < x1 - 4; x += 3) if (r() < 0.6) p.set(x, Math.round(cy + (r() - 0.5) * 2), "soil1");
  // edging stones along the front curve
  for (let x = x0 + 2; x < x1 - 3; x += 5) {
    const nx = (x + 2 - cx) / rx;
    const y = Math.round(cy + ry * Math.sqrt(Math.max(0, 1 - nx * nx)) - 1);
    stone(p, x, y - 1, 5, 3, r() < 0.5 ? ["stone1", "stone3", "stone4", "stone5"] : ["stone0", "stone2", "stone3", "stone4"]);
  }
}

/* ---------------------------------------------------------------- the sky */

/** The sky in hand-set bands, each edge an ordered dither three pixels deep. */
export function sky(p: Pix, top: number, bottom: number, bands = 6) {
  const step = (bottom - top) / bands;
  for (let y = top; y < bottom; y += 1) {
    for (let x = 0; x < p.w; x += 1) {
      const f = (y - top) / step;
      const i = Math.floor(f);
      const into = f - i;
      const band = into > 0.72 && bayer(x, y) < (into - 0.72) / 0.28 ? i + 1 : i;
      p.set(x, y, `sky${Math.min(bands - 1, band)}`);
    }
  }
}

/** A long, flat-bottomed cloud. */
export function cloud(p: Pix, x: number, y: number, w: number, seed: number) {
  const r = rng(seed);
  const puffs = Math.max(3, Math.round(w / 9));
  for (let i = 0; i < puffs; i += 1) {
    const cx = x + (w * (i + 0.5)) / puffs;
    const rr = 4 + r() * 4 + (i === Math.floor(puffs / 2) ? 3 : 0);
    p.ellipse(cx, y - rr * 0.45, rr, rr * 0.7, (px, py, nx, ny) => (py > y ? null : ny < -0.35 && nx < 0.3 ? "white3" : "white2"));
  }
  p.hline(x + 3, x + w - 3, y, "white1");
}

/** Hills on the horizon: three layers, further ones paler. */
export function hills(p: Pix, horizon: number, seed: number) {
  const r = rng(seed);
  const waves = [0, 1, 2].map(() => [r() * 6, r() * 6, r() * 6]);
  [0, 1, 2].forEach((layer) => {
    const [a, b, c] = waves[layer];
    const lift = 26 - layer * 8;
    for (let x = 0; x < p.w; x += 1) {
      const top = Math.round(horizon - lift - Math.sin(x / 47 + a) * 6 - Math.sin(x / 19 + b) * 2.5 - Math.sin(x / 83 + c) * 5);
      for (let y = top; y < horizon; y += 1) p.set(x, y, `far${layer}`);
    }
  });
}
