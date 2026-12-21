/**
 * Our Little World in pixel art: the compositor (docs/PIXEL_ART_STYLE_GUIDE.md §16).
 *
 * A scene is described, not painted by hand:
 *   - `base` paints the generated environment (sky, hills, terrain) straight
 *     into the picture;
 *   - `drawables` are everything that stands: each has a layer, a foot point,
 *     its art for the current state, and optionally a transform, a contact
 *     shadow, lights and animation frames;
 *   - `lights` and `fill` light the finished picture.
 *
 * `compose()` paints it once: the base, every contact shadow, the drawables
 * in depth order (core.ts), then the light. For each animated drawable it
 * re-composes only that drawable's box once per frame, with everything that
 * stands in front of it, so an animation can never cover what is in front of
 * it, and is lit exactly like the scene. The result feeds the stage
 * (stage.tsx), which shows one picture per phase plus those small overlays.
 *
 * Nothing here knows about gameplay: callers turn the app's data into a
 * SceneSpec (see scenes/meadow.ts).
 */
import { sortByDepth, transformPoint, type Layer, type Transform } from "./core";
import { evenFrames, pixOf, stateFrame, type SpriteAsset } from "./asset";
import { shadow as groundShadow } from "./kit";
import type { ColorName, LightKind, Phase } from "./palette";
import { Pix, type Mote, type Overlay } from "./pix";

/** A picture and the pixel in it that stands on the ground. */
export type Art = { pix: Pix; anchor: { x: number; y: number } };

export type Light = {
  /** Relative to the drawable's foot (or absolute, in SceneSpec.lights). */
  x: number;
  y: number;
  radius: number;
  strength?: number;
  kind?: LightKind;
  /** Vertical squash of the pool of light (1 = round). */
  squash?: number;
};

export type Shadow = {
  rx: number;
  ry: number;
  /** Offset from the foot; outdoors shadows fall a little to the right. */
  dx?: number;
  dy?: number;
  /** Ground colour → its shadow colour (kit.GRASS_SHADE, or a floor's map). */
  steps: Record<ColorName, ColorName>;
};

export type Animation = {
  arts: Art[];
  /** Milliseconds per frame (from OpenPixel, or set by code). */
  durations: number[];
  phases?: Phase[];
  /** Ping-pong (1 2 3 2 1) rather than loop. */
  alternate?: boolean;
  delay?: number;
};

export type Drawable = {
  /** Stable and unique in the scene: overlays, tap targets and the layer view use it. */
  id: string;
  layer: Layer;
  /** The foot, in art pixels. */
  x: number;
  y: number;
  /** How it looks in its current state (the first frame, if it is animated). */
  art: Art;
  /** Frames that replace `art` in turn. A frame never moves the foot. */
  animation?: Animation;
  transform?: Transform;
  /** A nudge within its layer (or its row, in the depth band). */
  z?: number;
  /** Contact shadows (and other darkenings of the ground under it, like damp soil). */
  shadow?: Shadow | readonly Shadow[];
  lights?: Light[];
};

export type SceneSpec = {
  w: number;
  h: number;
  /** The generated environment: background and terrain, painted directly. */
  base: (p: Pix) => void;
  drawables: Drawable[];
  lights?: Light[];
  /** A low light everywhere (an interior after dark). */
  fill?: { level: number; kind?: LightKind };
  /** Animations that belong to the base itself (water shimmer): frames of a region, made by the caller. */
  baseOverlays?: (p: Pix) => Overlay[];
  motes?: Mote[];
  stars?: [number, number, number][];
  moon?: { x: number; y: number };
};

export type Box = { x: number; y: number; w: number; h: number };

export type ComposedScene = {
  base: Pix;
  overlays: Overlay[];
  motes: Mote[];
  stars: [number, number, number][];
  moon?: { x: number; y: number };
  /** Each drawable's drawn box (all frames), for tap targets and review. */
  boxes: Record<string, Box & { layer: Layer }>;
  /** Each drawable's still art where it stands, for selection outlines. */
  stills: Record<string, { art: Art; x: number; y: number }>;
};

/* -------------------------------------------------------------- the art */

/** A hand-finished asset in one state, optionally re-coloured. */
export function artOf(a: SpriteAsset, opts: { state?: string; swap?: Record<ColorName, ColorName> } = {}): Art {
  return { pix: pixOf(stateFrame(a, opts.state), opts.swap), anchor: a.anchor };
}

/** A hand-finished loop, as an animation (frame 0 is also its still art). */
export function animationOf(a: SpriteAsset, opts: { swap?: Record<ColorName, ColorName>; alternate?: boolean; delay?: number } = {}): Animation {
  return {
    arts: a.frames.map((f) => ({ pix: pixOf(f, opts.swap), anchor: a.anchor })),
    durations: [...a.durations],
    phases: a.phases ? [...a.phases] : undefined,
    alternate: opts.alternate,
    delay: opts.delay,
  };
}

/**
 * Generated art (P-6): a w × h buffer with its foot at `anchor`, drawn by a
 * kit generator that is told where the foot is. Generators' own shadows and
 * lights don't carry over (the compositor adds them from `shadow`/`lights`).
 */
export function generated(w: number, h: number, anchor: { x: number; y: number }, draw: (p: Pix, footX: number, footY: number) => void): Art {
  const pix = new Pix(w, h);
  draw(pix, anchor.x, anchor.y);
  return trim({ pix, anchor });
}

/** An art cut to its painted pixels (its foot kept), so its box is what you see. */
export function trim(art: Art): Art {
  const { pix } = art;
  let x0 = pix.w, y0 = pix.h, x1 = -1, y1 = -1;
  for (let y = 0; y < pix.h; y += 1) {
    for (let x = 0; x < pix.w; x += 1) {
      if (!pix.get(x, y)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { pix: new Pix(1, 1), anchor: { x: 0, y: 0 } };
  return { pix: pix.crop(x0, y0, x1 - x0 + 1, y1 - y0 + 1), anchor: { x: art.anchor.x - x0, y: art.anchor.y - y0 } };
}

/**
 * The ring of pixels just outside an art's silhouette (4-neighbours), as a
 * picture one pixel larger on every side: for selection outlines (guide §12).
 */
export function silhouetteRing(art: Art): { pix: Pix; x: number; y: number } {
  const { pix } = art;
  const out = new Pix(pix.w + 2, pix.h + 2);
  for (let y = -1; y <= pix.h; y += 1) {
    for (let x = -1; x <= pix.w; x += 1) {
      if (pix.get(x, y)) continue;
      if (pix.get(x - 1, y) || pix.get(x + 1, y) || pix.get(x, y - 1) || pix.get(x, y + 1)) out.set(x + 1, y + 1, 1);
    }
  }
  return { pix: out, x: -art.anchor.x - 1, y: -art.anchor.y - 1 };
}

/** An art turned or mirrored by whole pixels, its foot carried along. */
export function transformArt(art: Art, t: Transform = "none"): Art {
  if (t === "none") return art;
  const anchor = transformPoint(t, art.anchor.x, art.anchor.y, art.pix.w, art.pix.h);
  return { pix: art.pix.transform(t), anchor };
}

const mirrorX = (t: Transform | undefined) => t === "flipX" || t === "rot180";

/* --------------------------------------------------------- composition */

type Prepared = Drawable & { arts: Art[]; still: Art; box: Box };

function prepare(d: Drawable): Prepared {
  const still = transformArt(d.art, d.transform);
  const arts = (d.animation?.arts ?? []).map((a) => transformArt(a, d.transform));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of [still, ...arts]) {
    x0 = Math.min(x0, d.x - a.anchor.x);
    y0 = Math.min(y0, d.y - a.anchor.y);
    x1 = Math.max(x1, d.x - a.anchor.x + a.pix.w);
    y1 = Math.max(y1, d.y - a.anchor.y + a.pix.h);
  }
  return { ...d, still, arts, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

const intersects = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function drawArt(target: Pix, art: Art, x: number, y: number, ox = 0, oy = 0) {
  target.blit(art.pix, x - art.anchor.x - ox, y - art.anchor.y - oy);
}

/** Paint a scene once: one indexed picture with its light, plus its overlays. */
export function compose(spec: SceneSpec): ComposedScene {
  const p = new Pix(spec.w, spec.h);
  spec.base(p);
  const overlays: Overlay[] = spec.baseOverlays ? spec.baseOverlays(p) : [];

  const sorted = sortByDepth(spec.drawables).map(prepare);
  const ids = new Set<string>();
  for (const d of sorted) {
    if (ids.has(d.id)) throw new Error(`Two drawables share the id ${d.id}`);
    ids.add(d.id);
  }

  // contact shadows lie on the ground, under everything that stands
  for (const d of sorted) {
    if (!d.shadow) continue;
    for (const s of Array.isArray(d.shadow) ? d.shadow : [d.shadow as Shadow]) {
      const dx = (s.dx ?? 0) * (mirrorX(d.transform) ? -1 : 1);
      groundShadow(p, d.x + dx, d.y + (s.dy ?? 0), s.rx, s.ry, s.steps);
    }
  }
  // what an overlay frame starts from: the base and its shadows, nothing that stands
  const ground = p.crop(0, 0, p.w, p.h);

  for (const d of sorted) drawArt(p, d.still, d.x, d.y);

  // light, after everything is in place
  for (const l of spec.lights ?? []) p.glow(l.x, l.y, l.radius, l.strength ?? 1, l.kind ?? "warm", l.squash ?? 1);
  for (const d of sorted) {
    for (const l of d.lights ?? []) {
      const lx = d.x + l.x * (mirrorX(d.transform) ? -1 : 1);
      p.glow(lx, d.y + l.y, l.radius, l.strength ?? 1, l.kind ?? "warm", l.squash ?? 1);
    }
  }
  if (spec.fill) p.fill(spec.fill.level, spec.fill.kind ?? "warm");

  // animations: each frame re-composed in its box, with what stands in front of it
  for (const d of sorted) {
    if (!d.animation || d.arts.length < 2) continue;
    const box = clip(d.box, p);
    if (!box) continue;
    const near = sorted.filter((o) => intersects(o.box, box));
    const frames = d.arts.map((frameArt) => {
      const f = ground.crop(box.x, box.y, box.w, box.h);
      for (const o of near) drawArt(f, o === d ? frameArt : o.still, o.x, o.y, box.x, box.y);
      f.lightFrom(p, box.x, box.y);
      return f;
    });
    const even = evenFrames(d.animation.durations, frames);
    overlays.push({
      id: d.id,
      x: box.x,
      y: box.y,
      frames: even.frames,
      duration: even.seconds,
      phases: d.animation.phases,
      alternate: d.animation.alternate,
      delay: d.animation.delay,
    });
  }

  const boxes: ComposedScene["boxes"] = {};
  const stills: ComposedScene["stills"] = {};
  for (const d of sorted) {
    boxes[d.id] = { ...d.box, layer: d.layer };
    stills[d.id] = { art: d.still, x: d.x, y: d.y };
  }
  return { base: p, overlays, motes: spec.motes ?? [], stars: spec.stars ?? [], moon: spec.moon, boxes, stills };
}

function clip(b: Box, p: Pix): Box | null {
  const x = Math.max(0, b.x);
  const y = Math.max(0, b.y);
  const w = Math.min(p.w, b.x + b.w) - x;
  const h = Math.min(p.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}
