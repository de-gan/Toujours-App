/**
 * From a map of labels (one region number per pixel) to a colouring page:
 * outlines that can be drawn at any size, and a place for every number.
 *
 * Shared by the photo converter and by scripts/coloring/build.mts, which
 * makes the built-in illustrations. Pure functions: no DOM.
 */

/** One area to fill. Short keys: a page holds hundreds of these. */
export type Region = {
  /** Index into the page's palette. */
  c: number;
  /** SVG path data, in page units. */
  d: string;
  /** Where the number goes: the centre of the largest circle that fits inside. */
  x: number;
  y: number;
  /** That circle's radius: how much room the number, and a fingertip, has. */
  r: number;
};

/** A colouring page. The longer side is always PAGE_SIZE units. */
export type Page = { w: number; h: number; palette: string[]; regions: Region[] };

export const PAGE_SIZE = 1000;

/** Numbers the connected areas of a map 0…n-1. */
export function components(source: Int32Array, w: number, h: number): { labels: Int32Array; count: number } {
  const labels = new Int32Array(w * h).fill(-1);
  const stack = new Int32Array(w * h);
  let count = 0;
  for (let i = 0; i < w * h; i++) {
    if (labels[i] >= 0) continue;
    const value = source[i];
    let top = 0;
    const visit = (j: number) => {
      if (labels[j] < 0 && source[j] === value) {
        labels[j] = count;
        stack[top++] = j;
      }
    };
    visit(i);
    while (top > 0) {
      const j = stack[--top];
      const x = j % w;
      if (x > 0) visit(j - 1);
      if (x < w - 1) visit(j + 1);
      if (j >= w) visit(j - w);
      if (j < w * (h - 1)) visit(j + w);
    }
    count++;
  }
  return { labels, count };
}

/** The largest circle inside every region (a chamfer distance transform). */
export function inscribed(labels: Int32Array, count: number, w: number, h: number) {
  const distance = new Float32Array(w * h).fill(1e9);
  const diagonal = Math.SQRT2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = labels[i];
      const onEdge =
        x === 0 || y === 0 || x === w - 1 || y === h - 1 ||
        labels[i - 1] !== v || labels[i + 1] !== v || labels[i - w] !== v || labels[i + w] !== v;
      if (onEdge) distance[i] = 0.5;
    }
  }
  const relax = (i: number, x: number, y: number, step: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const j = y * w + x;
    if (labels[j] === labels[i] && distance[j] + step < distance[i]) distance[i] = distance[j] + step;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      relax(i, x - 1, y, 1);
      relax(i, x, y - 1, 1);
      relax(i, x - 1, y - 1, diagonal);
      relax(i, x + 1, y - 1, diagonal);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      relax(i, x + 1, y, 1);
      relax(i, x, y + 1, 1);
      relax(i, x + 1, y + 1, diagonal);
      relax(i, x - 1, y + 1, diagonal);
    }
  }
  const radius = new Float32Array(count);
  const at = new Int32Array(count);
  for (let i = 0; i < w * h; i++) {
    if (distance[i] > radius[labels[i]]) {
      radius[labels[i]] = distance[i];
      at[labels[i]] = i;
    }
  }
  return { radius, at };
}

/** Rounds outlines: each pixel near a border takes the commonest label around it. */
export function smoothLabels(labels: Int32Array, w: number, h: number, radius: number, passes: number): Int32Array {
  const offsets: [number, number][] = [];
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) if (x * x + y * y <= radius * radius + 1) offsets.push([x, y]);
  }
  let current = labels;
  for (let pass = 0; pass < passes; pass++) {
    const next = current.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const v = current[i];
        const inside =
          (x < radius || current[i - radius] === v) &&
          (x >= w - radius || current[i + radius] === v) &&
          (y < radius || current[i - radius * w] === v) &&
          (y >= h - radius || current[i + radius * w] === v);
        if (inside) continue;
        const votes = new Map<number, number>();
        let best = v;
        let most = 0;
        for (const [dx, dy] of offsets) {
          const X = Math.min(w - 1, Math.max(0, x + dx));
          const Y = Math.min(h - 1, Math.max(0, y + dy));
          const label = current[Y * w + X];
          const n = (votes.get(label) ?? 0) + 1;
          votes.set(label, n);
          if (n > most || (n === most && label === v)) {
            most = n;
            best = label;
          }
        }
        next[i] = best;
      }
    }
    current = next;
  }
  return current;
}

type Point = [number, number];

/** Douglas–Peucker: drops the points a line doesn't need. */
function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: Point[] = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    const [ax, ay] = points[from];
    const dx = points[to][0] - ax;
    const dy = points[to][1] - ay;
    const length = Math.hypot(dx, dy);
    let farthest = -1;
    let most = tolerance;
    for (let i = from + 1; i < to; i++) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      const d = length ? Math.abs(px * dy - py * dx) / length : Math.hypot(px, py);
      if (d > most) {
        most = d;
        farthest = i;
      }
    }
    if (farthest > 0) {
      keep[farthest] = 1;
      stack.push([from, farthest], [farthest, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Evens out the pixel steps of a border, keeping its ends (or its loop) in place. */
function relaxLine(points: Point[], loop: boolean, passes: number): Point[] {
  let line = points;
  for (let pass = 0; pass < passes; pass++) {
    const last = line.length - 1;
    line = line.map((p, i): Point => {
      if (!loop && (i === 0 || i === last)) return p;
      const a = loop ? line[(i - 1 + last) % last] : line[i - 1];
      const b = loop ? line[(i + 1) % last] : line[i + 1];
      return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
    });
  }
  return line;
}

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

/**
 * The outline of every region as path data. Each border between two regions
 * is traced and smoothed once and used by both, so neighbours meet exactly:
 * no gaps and no overlaps, however much a line is simplified.
 */
export function trace(labels: Int32Array, count: number, w: number, h: number, scale: number): string[] {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : labels[y * w + x]);
  /** The regions on the left and right when leaving corner (x, y) in direction d. */
  const sides = (x: number, y: number, d: number): [number, number] =>
    d === 0 ? [at(x, y - 1), at(x, y)]
    : d === 1 ? [at(x, y), at(x - 1, y)]
    : d === 2 ? [at(x - 1, y), at(x - 1, y - 1)]
    : [at(x - 1, y - 1), at(x, y - 1)];
  const border = (x: number, y: number, d: number) => {
    const X = x + DX[d];
    const Y = y + DY[d];
    if (X < 0 || Y < 0 || X > w || Y > h) return false;
    const [left, right] = sides(x, y, d);
    return left !== right;
  };
  const degree = (x: number, y: number) => {
    let n = 0;
    for (let d = 0; d < 4; d++) if (border(x, y, d)) n++;
    return n;
  };

  type Line = { from: number; to: number; points: Point[]; straight: boolean };
  const outlines: Line[][] = Array.from({ length: count }, () => []);
  const corner = (x: number, y: number) => y * (w + 1) + x;
  const seen = new Uint8Array((w + 1) * (h + 1) * 4);

  const walk = (startX: number, startY: number, startD: number) => {
    const [left, right] = sides(startX, startY, startD);
    const points: Point[] = [[startX, startY]];
    let x = startX;
    let y = startY;
    let d = startD;
    for (;;) {
      seen[4 * corner(x, y) + d] = 1;
      x += DX[d];
      y += DY[d];
      const back = (d + 2) % 4;
      seen[4 * corner(x, y) + back] = 1;
      points.push([x, y]);
      if ((x === startX && y === startY) || degree(x, y) !== 2) break;
      d = [0, 1, 2, 3].find((next) => next !== back && border(x, y, next))!;
    }
    const straight = left < 0 || right < 0; // the page's own edge
    const loop = x === startX && y === startY;
    const line = simplify(straight ? points : relaxLine(points, loop, 6), straight ? 0.01 : 0.55);
    const from = corner(startX, startY);
    const to = corner(x, y);
    if (right >= 0) outlines[right].push({ from, to, points: line, straight });
    if (left >= 0) outlines[left].push({ from: to, to: from, points: line.slice().reverse(), straight });
  };

  // Lines between junctions first, then the closed loops that touch none.
  for (const junctionsOnly of [true, false]) {
    for (let y = 0; y <= h; y++) {
      for (let x = 0; x <= w; x++) {
        if (junctionsOnly && degree(x, y) <= 2) continue;
        for (let d = 0; d < 4; d++) if (border(x, y, d) && !seen[4 * corner(x, y) + d]) walk(x, y, d);
      }
    }
  }

  const number = (v: number) => String(Math.round(v * scale * 10) / 10);
  const place = (p: Point) => `${number(p[0])} ${number(p[1])}`;
  const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  /** Curves through the midpoints: the same line whichever way it is walked. */
  const draw = ({ points, straight }: Line) => {
    if (straight || points.length === 2) return points.slice(1).map((p) => `L${place(p)}`).join("");
    let d = "";
    for (let i = 1; i < points.length - 1; i++) {
      const end = i === points.length - 2 ? points[i + 1] : middle(points[i], points[i + 1]);
      d += `Q${place(points[i])} ${place(end)}`;
    }
    return d;
  };

  return outlines.map((lines) => {
    const left = new Set(lines);
    let d = "";
    while (left.size) {
      let line: Line = left.values().next().value!;
      const start = line.from;
      d += `M${place(line.points[0])}`;
      for (;;) {
        left.delete(line);
        d += draw(line);
        if (line.to === start) break;
        const from: number = line.to;
        const next = [...left].find((other) => other.from === from);
        if (!next) break;
        line = next;
      }
      d += "Z";
    }
    return d;
  });
}

/** Puts a page together from connected labels and the colour of each. */
export function buildPage(labels: Int32Array, colorOf: ArrayLike<number>, count: number, palette: string[], w: number, h: number): Page {
  const scale = PAGE_SIZE / Math.max(w, h);
  const { radius, at } = inscribed(labels, count, w, h);
  const round = (v: number) => Math.round(v * 10) / 10;
  return {
    w: Math.round(w * scale),
    h: Math.round(h * scale),
    palette,
    regions: trace(labels, count, w, h, scale).map((d, i) => ({
      c: colorOf[i],
      d,
      x: round(((at[i] % w) + 0.5) * scale),
      y: round((Math.floor(at[i] / w) + 0.5) * scale),
      r: round(radius[i] * scale),
    })),
  };
}
