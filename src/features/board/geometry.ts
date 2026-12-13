/**
 * Pure board geometry: no DOM, no React, so it can be tested on its own.
 *
 * Board units throughout. An element's (x, y) is its top-left corner before
 * rotation; it rotates about its centre, in degrees, clockwise.
 */
import {
  BOARD_HEIGHT,
  BOARD_OVERHANG,
  BOARD_WIDTH,
  POSITION_LIMITS,
  MAX_ITEM_SIZE,
  MAX_STROKE_NUMBERS,
  MIN_ITEM_SIZE,
  type FrameKey,
} from "./constants";
import type { Geometry } from "./model";

export type Point = { x: number; y: number };

const RAD = Math.PI / 180;

export function rotate(point: Point, degrees: number): Point {
  const a = degrees * RAD;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

export const center = (g: Geometry): Point => ({ x: g.x + g.width / 2, y: g.y + g.height / 2 });

/** A board point in the element's own unrotated frame, relative to its top-left corner. */
export function toLocal(g: Geometry, point: Point): Point {
  const c = center(g);
  const p = rotate({ x: point.x - c.x, y: point.y - c.y }, -g.rotation);
  return { x: p.x + g.width / 2, y: p.y + g.height / 2 };
}

/** The four corners on the board, clockwise from top-left. */
export function corners(g: Geometry): Point[] {
  const c = center(g);
  return [
    { x: -g.width / 2, y: -g.height / 2 },
    { x: g.width / 2, y: -g.height / 2 },
    { x: g.width / 2, y: g.height / 2 },
    { x: -g.width / 2, y: g.height / 2 },
  ].map((corner) => {
    const p = rotate(corner, g.rotation);
    return { x: p.x + c.x, y: p.y + c.y };
  });
}

export function bounds(g: Geometry) {
  const points = corners(g);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Keeps an element's centre on the board (plus the overhang it may have). */
export function keepOnBoard(g: Geometry): Geometry {
  const width = clamp(g.width, MIN_ITEM_SIZE, MAX_ITEM_SIZE);
  const height = clamp(g.height, MIN_ITEM_SIZE, MAX_ITEM_SIZE);
  const cx = clamp(g.x + g.width / 2, -BOARD_OVERHANG / 2, BOARD_WIDTH + BOARD_OVERHANG / 2);
  const cy = clamp(g.y + g.height / 2, -BOARD_OVERHANG / 2, BOARD_HEIGHT + BOARD_OVERHANG / 2);
  const { min, maxX, maxY } = POSITION_LIMITS;
  return { ...g, width, height, x: clamp(cx - width / 2, min, maxX), y: clamp(cy - height / 2, min, maxY) };
}

/** Rotation kept within (-180, 180]. */
export function normalizeAngle(degrees: number): number {
  let a = degrees % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
}

/** Snaps to the nearest multiple of 45° when within `tolerance` of it. */
export function snapAngle(degrees: number, tolerance = 3): number {
  const nearest = Math.round(degrees / 45) * 45;
  return Math.abs(degrees - nearest) <= tolerance ? nearest : degrees;
}

export type Corner = "nw" | "ne" | "se" | "sw";
const CORNER_SIGN: Record<Corner, Point> = {
  nw: { x: -1, y: -1 },
  ne: { x: 1, y: -1 },
  se: { x: 1, y: 1 },
  sw: { x: -1, y: 1 },
};

/**
 * Resizes from a corner handle while the opposite corner stays where it is,
 * whatever the rotation. `proportional` keeps the aspect ratio.
 */
export function resizeFromCorner(start: Geometry, corner: Corner, pointer: Point, proportional: boolean): Geometry {
  const sign = CORNER_SIGN[corner];
  const c = center(start);
  const anchorOffset = rotate({ x: (-sign.x * start.width) / 2, y: (-sign.y * start.height) / 2 }, start.rotation);
  const anchor = { x: c.x + anchorOffset.x, y: c.y + anchorOffset.y };
  const local = rotate({ x: pointer.x - anchor.x, y: pointer.y - anchor.y }, -start.rotation);

  let width = Math.max(MIN_ITEM_SIZE, sign.x * local.x);
  let height = Math.max(MIN_ITEM_SIZE, sign.y * local.y);
  if (proportional) {
    const scale = Math.max(width / start.width, height / start.height);
    const min = MIN_ITEM_SIZE / Math.min(start.width, start.height);
    const s = Math.max(scale, min);
    width = start.width * s;
    height = start.height * s;
  }
  width = Math.min(width, MAX_ITEM_SIZE);
  height = Math.min(height, MAX_ITEM_SIZE);

  const half = rotate({ x: (sign.x * width) / 2, y: (sign.y * height) / 2 }, start.rotation);
  const nc = { x: anchor.x + half.x, y: anchor.y + half.y };
  return { ...start, width, height, x: nc.x - width / 2, y: nc.y - height / 2 };
}

/** The rotation that turns the element by the angle the pointer swept around its centre. */
export function rotateTowards(start: Geometry, from: Point, to: Point): number {
  const c = center(start);
  const a0 = Math.atan2(from.y - c.y, from.x - c.x);
  const a1 = Math.atan2(to.y - c.y, to.x - c.x);
  return normalizeAngle(start.rotation + (a1 - a0) / RAD);
}

/* ---------------------------------------------------------------- layers */

export type Arrange = "front" | "forward" | "backward" | "back";

/**
 * The new `z` that moves an element one step or all the way. Fractional, so
 * nothing else is renumbered. Returns null when it's already there.
 */
export function arrangedZ(id: string, ordered: readonly { id: string; z: number }[], how: Arrange): number | null {
  const index = ordered.findIndex((entry) => entry.id === id);
  if (index < 0) return null;
  const last = ordered.length - 1;
  switch (how) {
    case "front":
      return index === last ? null : ordered[last].z + 1;
    case "back":
      return index === 0 ? null : ordered[0].z - 1;
    case "forward": {
      if (index === last) return null;
      const above = ordered[index + 1].z;
      const next = ordered[index + 2]?.z;
      return next === undefined ? above + 1 : (above + next) / 2;
    }
    case "backward": {
      if (index === 0) return null;
      const below = ordered[index - 1].z;
      const next = ordered[index - 2]?.z;
      return next === undefined ? below - 1 : (below + next) / 2;
    }
  }
}

/* ---------------------------------------------------------------- photos */

/** Frame margins as fractions of the element's width: [side, top, bottom]. */
export const FRAME_MARGINS: Record<FrameKey, [number, number, number]> = {
  polaroid: [0.055, 0.055, 0.22],
  print: [0.035, 0.035, 0.035],
  tape: [0.035, 0.035, 0.035],
  pin: [0.035, 0.035, 0.035],
  bare: [0, 0, 0],
};

/** The height that shows a picture of `aspect` (w/h) undistorted in a frame `width` wide. */
export function photoHeight(width: number, aspect: number, frame: FrameKey): number {
  const [side, top, bottom] = FRAME_MARGINS[frame];
  const inner = width * (1 - 2 * side);
  return inner / aspect + width * (top + bottom);
}

/* -------------------------------------------------------------- drawings */

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / length, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Ramer–Douglas–Peucker: fewer points, same line. */
export function simplify(points: readonly Point[], tolerance: number): Point[] {
  if (points.length <= 2) return [...points];
  let index = 0;
  let max = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegment(points[i], first, last);
    if (d > max) {
      max = d;
      index = i;
    }
  }
  if (max <= tolerance) return [first, last];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

/**
 * Turns a pen stroke (board points) into a drawing element's geometry and
 * content: points relative to its own box, with room for the line width.
 * Returns null for a stroke too long to store even after simplifying.
 */
export function strokeToDrawing(points: readonly Point[], size: number) {
  if (points.length === 0) return null;
  let simplified = simplify(points, Math.max(0.4, size * 0.08));
  let tolerance = size * 0.2;
  while (simplified.length * 2 > MAX_STROKE_NUMBERS && tolerance < 200) {
    simplified = simplify(points, tolerance);
    tolerance *= 2;
  }
  if (simplified.length * 2 > MAX_STROKE_NUMBERS) return null;

  const pad = size / 2 + 2;
  const xs = simplified.map((p) => p.x);
  const ys = simplified.map((p) => p.y);
  const left = Math.min(...xs) - pad;
  const top = Math.min(...ys) - pad;
  const width = Math.max(MIN_ITEM_SIZE, Math.max(...xs) + pad - left);
  const height = Math.max(MIN_ITEM_SIZE, Math.max(...ys) + pad - top);
  const flat = simplified.flatMap((p) => [Math.round((p.x - left) * 10) / 10, Math.round((p.y - top) * 10) / 10]);
  if (flat.length === 2) flat.push(flat[0] + 0.1, flat[1]); // a dot
  return { geometry: { x: left, y: top, width, height, rotation: 0 }, points: flat, w0: width, h0: height };
}

/** A smooth SVG path through flat [x, y, …] points (quadratic curves through midpoints). */
export function smoothPath(flat: readonly number[]): string {
  const n = flat.length / 2;
  if (n === 0) return "";
  const x = (i: number) => flat[i * 2];
  const y = (i: number) => flat[i * 2 + 1];
  if (n < 3) {
    return `M${x(0)} ${y(0)}` + (n === 2 ? ` L${x(1)} ${y(1)}` : "");
  }
  let d = `M${x(0)} ${y(0)}`;
  for (let i = 1; i < n - 1; i++) {
    const mx = (x(i) + x(i + 1)) / 2;
    const my = (y(i) + y(i + 1)) / 2;
    d += ` Q${x(i)} ${y(i)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  d += ` L${x(n - 1)} ${y(n - 1)}`;
  return d;
}

/**
 * Does an eraser of `radius` (board units) at `point` touch this drawing's
 * line? The drawing may have been moved, rotated or resized since it was drawn.
 */
export function eraserHits(
  g: Geometry,
  content: { points: readonly number[]; w0: number; h0: number; size: number },
  point: Point,
  radius: number,
): boolean {
  const local = toLocal(g, point);
  const sx = content.w0 / g.width;
  const sy = content.h0 / g.height;
  const p = { x: local.x * sx, y: local.y * sy };
  const reach = radius * Math.max(sx, sy) + content.size / 2;
  // Cheap reject: outside the drawing's box plus the reach.
  if (p.x < -reach || p.y < -reach || p.x > content.w0 + reach || p.y > content.h0 + reach) return false;
  const pts = content.points;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    if (distanceToSegment(p, { x: pts[i], y: pts[i + 1] }, { x: pts[i + 2], y: pts[i + 3] }) <= reach) return true;
  }
  return pts.length === 2 && Math.hypot(p.x - pts[0], p.y - pts[1]) <= reach;
}
