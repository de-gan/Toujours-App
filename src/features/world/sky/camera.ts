/**
 * The view onto the sky. Stars live in sky units (0–10,000 on both axes,
 * whatever the screen: see SKY_SIZE); the camera says which sky point is at
 * the top-left of the view (`x`, `y`) and how many pixels one sky unit takes
 * (`scale`). Pure functions, no imports: the unit tests load this directly.
 */

export const SKY = 10_000;

export type Camera = { x: number; y: number; scale: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

/** How far in and out you may zoom, relative to fitting the whole sky. */
const MIN_FACTOR = 0.9;
const MAX_FACTOR = 12;

/** The scale that shows the whole sky (it is square; the view may not be). */
export function fitScale(view: Size): number {
  return Math.min(view.width, view.height) / SKY;
}

export function scaleLimits(view: Size): { min: number; max: number } {
  const fit = fitScale(view);
  return { min: fit * MIN_FACTOR, max: fit * MAX_FACTOR };
}

/** Keeps some of the sky in view: you can't pan off into nothing. */
export function clampCamera(camera: Camera, view: Size): Camera {
  const { min, max } = scaleLimits(view);
  const scale = Math.min(max, Math.max(min, camera.scale));
  const visibleW = view.width / scale;
  const visibleH = view.height / scale;
  // When the view is larger than the sky, centre it; otherwise allow a margin.
  const clampAxis = (start: number, visible: number) => {
    if (visible >= SKY) return (SKY - visible) / 2;
    const margin = visible * 0.25;
    return Math.min(SKY - visible + margin, Math.max(-margin, start));
  };
  return { x: clampAxis(camera.x, visibleW), y: clampAxis(camera.y, visibleH), scale };
}

export function toScreen(camera: Camera, point: Point): Point {
  return { x: (point.x - camera.x) * camera.scale, y: (point.y - camera.y) * camera.scale };
}

export function toSky(camera: Camera, point: Point): Point {
  return { x: camera.x + point.x / camera.scale, y: camera.y + point.y / camera.scale };
}

/** Zooms by `factor`, keeping the sky point under `anchor` (screen) where it is. */
export function zoomAt(camera: Camera, view: Size, factor: number, anchor: Point): Camera {
  const { min, max } = scaleLimits(view);
  const scale = Math.min(max, Math.max(min, camera.scale * factor));
  const before = toSky(camera, anchor);
  return clampCamera({ x: before.x - anchor.x / scale, y: before.y - anchor.y / scale, scale }, view);
}

/** Shows these points (with room around them), or the whole sky when there are none. */
/**
 * A camera showing all these points, clear of what is drawn over the edges
 * of the view (the HUD on top, the zoom controls on the side, the
 * navigation at the bottom): `inset` pixels on each side, then `padding`
 * of the points' own span.
 */
export function fitPoints(points: readonly Point[], view: Size, padding = 0.08, inset: Size = { width: 64, height: 76 }): Camera {
  if (points.length === 0 || view.width <= 0 || view.height <= 0) {
    const scale = fitScale(view) || 1;
    return clampCamera({ x: (SKY - view.width / scale) / 2, y: (SKY - view.height / scale) / 2, scale }, view);
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  // A single star (or a tight group) is not blown up: at most 4× the whole-sky fit.
  const floor = SKY / 4;
  const spanX = Math.max(maxX - minX, floor) * (1 + padding * 2);
  const spanY = Math.max(maxY - minY, floor) * (1 + padding * 2);
  const usable = { width: Math.max(view.width - inset.width * 2, view.width / 2), height: Math.max(view.height - inset.height * 2, view.height / 2) };
  const scale = Math.min(usable.width / spanX, usable.height / spanY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return clampCamera({ x: cx - view.width / scale / 2, y: cy - view.height / scale / 2, scale }, view);
}

/** Moves the view so this point is in the middle, at the current zoom. */
export function centreOn(camera: Camera, view: Size, point: Point): Camera {
  return clampCamera({ ...camera, x: point.x - view.width / camera.scale / 2, y: point.y - view.height / camera.scale / 2 }, view);
}

/** A sky point, rounded and kept inside the sky (what the database accepts). */
export function inSky(point: Point): Point {
  const clamp = (value: number) => Math.min(SKY, Math.max(0, Math.round(value)));
  return { x: clamp(point.x), y: clamp(point.y) };
}
