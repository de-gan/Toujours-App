/** Small drawing kit for the built-in illustrations: every function returns SVG path data. */
export type Shape = { color: string; d: string };
export type Scene = { w: number; h: number; palette: Record<string, string>; shapes: Shape[] };

const n = (v: number) => Math.round(v * 10) / 10;
export const rad = (degrees: number) => (degrees * Math.PI) / 180;
export const polar = (cx: number, cy: number, r: number, degrees: number): [number, number] => [cx + r * Math.cos(rad(degrees)), cy + r * Math.sin(rad(degrees))];

export const poly = (points: [number, number][]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
export const rect = (x: number, y: number, w: number, h: number) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
export const ellipse = (cx: number, cy: number, rx: number, ry = rx, turn = 0) => {
  const [ax, ay] = [cx - rx * Math.cos(rad(turn)), cy - rx * Math.sin(rad(turn))];
  const [bx, by] = [cx + rx * Math.cos(rad(turn)), cy + rx * Math.sin(rad(turn))];
  return `M${n(ax)} ${n(ay)}A${rx} ${ry} ${turn} 1 1 ${n(bx)} ${n(by)}A${rx} ${ry} ${turn} 1 1 ${n(ax)} ${n(ay)}Z`;
};

/** A smooth closed shape through points (Catmull–Rom). */
export function blob(points: [number, number][]): string {
  const k = points.length;
  const p = (i: number) => points[(i + k) % k];
  let d = `M${n(points[0][0])} ${n(points[0][1])}`;
  for (let i = 0; i < k; i++) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return `${d}Z`;
}

/** Land from a smooth skyline down to `bottom`. */
export function land(points: [number, number][], bottom: number): string {
  let d = `M${points[0][0]} ${bottom}L${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const e = points[Math.min(points.length - 1, i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${c[0]} ${c[1]}`;
  }
  return `${d}L${points[points.length - 1][0]} ${bottom}Z`;
}

/** Turns coordinates written along an axis (u forward, v to the side) into the page. */
const along = (x: number, y: number, degrees: number) => {
  const [c, s] = [Math.cos(rad(degrees)), Math.sin(rad(degrees))];
  return (u: number, v: number) => `${n(x + u * c - v * s)} ${n(y + u * s + v * c)}`;
};

/** A rounded petal from (x, y), pointing in `degrees`. */
export function petal(x: number, y: number, length: number, width: number, degrees: number, notch = 0): string {
  const at = along(x, y, degrees);
  const w = width / 2;
  return `M${at(0, 0)}C${at(length * 0.25, -w * 0.7)} ${at(length * 0.5, -w * 1.25)} ${at(length * 0.8, -w * 0.9)}C${at(length * 1.02, -w * 0.6)} ${at(length, -w * 0.2)} ${at(length * (1 - notch), 0)}C${at(length, w * 0.2)} ${at(length * 1.02, w * 0.6)} ${at(length * 0.8, w * 0.9)}C${at(length * 0.5, w * 1.25)} ${at(length * 0.25, w * 0.7)} ${at(0, 0)}Z`;
}
/** A pointed leaf. */
export function leaf(x: number, y: number, length: number, width: number, degrees: number): string {
  const at = along(x, y, degrees);
  const w = width / 2;
  return `M${at(0, 0)}C${at(length * 0.2, -w * 1.1)} ${at(length * 0.6, -w * 1.2)} ${at(length, 0)}C${at(length * 0.6, w * 1.2)} ${at(length * 0.2, w * 1.1)} ${at(0, 0)}Z`;
}
/** One side of the same leaf, for a second tone. */
export function halfLeaf(x: number, y: number, length: number, width: number, degrees: number): string {
  const at = along(x, y, degrees);
  const w = width / 2;
  return `M${at(0, 0)}C${at(length * 0.2, w * 1.1)} ${at(length * 0.6, w * 1.2)} ${at(length, 0)}Z`;
}
export const twoTone = (light: string, dark: string, x: number, y: number, length: number, width: number, degrees: number): Shape[] => [
  { color: light, d: leaf(x, y, length, width, degrees) },
  { color: dark, d: halfLeaf(x, y, length, width, degrees) },
];

export function heart(cx: number, cy: number, s: number, turn = 0): string {
  const at = along(cx, cy, turn);
  return `M${at(0, s * 0.95)}C${at(-s * 1.5, 0)} ${at(-s * 0.9, -s * 1.05)} ${at(0, -s * 0.35)}C${at(s * 0.9, -s * 1.05)} ${at(s * 1.5, 0)} ${at(0, s * 0.95)}Z`;
}
export function star(cx: number, cy: number, outer: number, inner: number, points: number, turn = -90): string {
  return poly(Array.from({ length: points * 2 }, (_, i) => polar(cx, cy, i % 2 ? inner : outer, turn + (i * 180) / points)));
}
/** A slice of a ring. */
export function arc(cx: number, cy: number, r0: number, r1: number, from: number, to: number): string {
  const large = to - from > 180 ? 1 : 0;
  const [a, b, c, d] = [polar(cx, cy, r1, from), polar(cx, cy, r1, to), polar(cx, cy, r0, to), polar(cx, cy, r0, from)];
  return `M${n(a[0])} ${n(a[1])}A${r1} ${r1} 0 ${large} 1 ${n(b[0])} ${n(b[1])}L${n(c[0])} ${n(c[1])}A${r0} ${r0} 0 ${large} 0 ${n(d[0])} ${n(d[1])}Z`;
}
/** A tapering line: a stem, a branch, a ripple. */
export function stroke(points: [number, number][], from: number, to = from): string {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const half = (from + ((to - from) * i) / (points.length - 1)) / 2;
    const [nx, ny] = [(-(b[1] - a[1]) / length) * half, ((b[0] - a[0]) / length) * half];
    left.push([p[0] + nx, p[1] + ny]);
    right.push([p[0] - nx, p[1] - ny]);
  });
  return blob([...left, ...right.reverse()]);
}
export const each = <T,>(count: number, make: (i: number) => T | T[]): T[] => Array.from({ length: count }, (_, i) => make(i)).flat() as T[];
