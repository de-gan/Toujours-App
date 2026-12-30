/** Steps that work on regions: cutting the photo up, joining what belongs together, choosing colours. */
import { components } from "../geometry.ts";
import { HUE, LIGHT, type Lab } from "./color.ts";

/**
 * SLIC superpixels: small, even patches that follow the photo's edges.
 * `shift` (0 to 1) moves the starting grid, which gives another reading of
 * the same photo.
 */
export function superpixels(
  pixels: Float32Array,
  edge: Float32Array,
  w: number,
  h: number,
  target: number,
  compactness: number,
  shift: number,
): { labels: Int32Array; count: number } {
  const step = Math.sqrt((w * h) / target);
  const centres: number[][] = [];
  const first = step * (0.25 + 0.5 * shift);
  for (let cy = first; cy < h; cy += step) {
    for (let cx = first; cx < w; cx += step) {
      // Start on the calmest pixel nearby, not on an edge.
      let bx = Math.floor(cx);
      let by = Math.floor(cy);
      let calmest = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = Math.min(w - 2, Math.max(1, Math.floor(cx) + dx));
          const y = Math.min(h - 2, Math.max(1, Math.floor(cy) + dy));
          if (edge[y * w + x] < calmest) {
            calmest = edge[y * w + x];
            bx = x;
            by = y;
          }
        }
      }
      const i = 3 * (by * w + bx);
      centres.push([pixels[i], pixels[i + 1], pixels[i + 2], bx, by]);
    }
  }

  const labels = new Int32Array(w * h);
  const distance = new Float32Array(w * h);
  const spatial = (compactness / step) ** 2;
  for (let round = 0; round < 8; round++) {
    distance.fill(Infinity);
    centres.forEach(([l, a, b, cx, cy], k) => {
      const x1 = Math.min(w, cx + step + 1);
      const y1 = Math.min(h, cy + step + 1);
      for (let y = Math.max(0, Math.floor(cy - step)); y < y1; y++) {
        for (let x = Math.max(0, Math.floor(cx - step)); x < x1; x++) {
          const n = y * w + x;
          const d =
            (LIGHT * (pixels[3 * n] - l)) ** 2 +
            (HUE * (pixels[3 * n + 1] - a)) ** 2 +
            (HUE * (pixels[3 * n + 2] - b)) ** 2 +
            spatial * ((x - cx) ** 2 + (y - cy) ** 2);
          if (d < distance[n]) {
            distance[n] = d;
            labels[n] = k;
          }
        }
      }
    });
    const sums = centres.map(() => [0, 0, 0, 0, 0, 0]);
    for (let n = 0; n < w * h; n++) {
      const sum = sums[labels[n]];
      sum[0] += pixels[3 * n];
      sum[1] += pixels[3 * n + 1];
      sum[2] += pixels[3 * n + 2];
      sum[3] += n % w;
      sum[4] += Math.floor(n / w);
      sum[5]++;
    }
    sums.forEach((sum, k) => {
      if (sum[5]) centres[k] = sum.slice(0, 5).map((v) => v / sum[5]);
    });
  }
  return components(labels, w, h);
}

type Border = { length: number; strength: number };
export type Patch = { lab: Lab; size: number; importance: number; borders: Map<number, Border> };

const difference = (a: Lab, b: Lab) =>
  Math.sqrt((LIGHT * (a[0] - b[0])) ** 2 + (HUE * (a[1] - b[1])) ** 2 + (HUE * (a[2] - b[2])) ** 2);

/** Regions and who touches whom. Only neighbours are ever joined. */
export class RegionGraph {
  readonly patches: (Patch | null)[];
  private readonly parent: Int32Array;
  private alive: number;

  constructor(labels: Int32Array, count: number, pixels: Float32Array, edge: Float32Array, matters: Float32Array, w: number, h: number) {
    const patches: Patch[] = Array.from({ length: count }, () => ({ lab: [0, 0, 0], size: 0, importance: 0, borders: new Map() }));
    for (let i = 0; i < w * h; i++) {
      const patch = patches[labels[i]];
      for (let c = 0; c < 3; c++) patch.lab[c] += pixels[3 * i + c];
      patch.importance += matters[i];
      patch.size++;
    }
    for (const patch of patches) {
      patch.lab = patch.lab.map((v) => v / patch.size) as Lab;
      patch.importance /= patch.size;
    }
    const touch = (i: number, j: number) => {
      const a = labels[i];
      const b = labels[j];
      if (a === b) return;
      const strength = Math.max(edge[i], edge[j]);
      for (const [from, to] of [[a, b], [b, a]]) {
        const border = patches[from].borders.get(to);
        if (border) {
          border.length++;
          border.strength += strength;
        } else patches[from].borders.set(to, { length: 1, strength });
      }
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (x < w - 1) touch(i, i + 1);
        if (y < h - 1) touch(i, i + w);
      }
    }
    this.patches = patches;
    this.parent = Int32Array.from({ length: count }, (_, i) => i);
    this.alive = count;
  }

  /** The region that `i` has become part of. */
  find(i: number): number {
    while (this.parent[i] !== i) i = this.parent[i] = this.parent[this.parent[i]];
    return i;
  }

  join(into: number, from: number) {
    const a = this.patches[into]!;
    const b = this.patches[from]!;
    const size = a.size + b.size;
    a.lab = a.lab.map((v, c) => (v * a.size + b.lab[c] * b.size) / size) as Lab;
    a.importance = (a.importance * a.size + b.importance * b.size) / size;
    a.size = size;
    a.borders.delete(from);
    for (const [other, border] of b.borders) {
      if (other === into) continue;
      const neighbour = this.patches[other]!;
      neighbour.borders.delete(from);
      const own = a.borders.get(other);
      const joined = own ? { length: own.length + border.length, strength: own.strength + border.strength } : border;
      a.borders.set(other, joined);
      neighbour.borders.set(into, joined);
    }
    this.patches[from] = null;
    this.parent[from] = into;
    this.alive--;
  }

  /** What joining two neighbours would lose: colour, a real edge, something that matters. */
  private loss(a: Patch, b: Patch, border: Border): number {
    const contrast = difference(a.lab, b.lab) + 0.35 * (border.strength / border.length);
    const size = ((a.size * b.size) / (a.size + b.size)) ** 0.75;
    const contact = Math.min(1, border.length / (4 * Math.sqrt(Math.min(a.size, b.size))));
    return (contrast ** 2 * size * (0.12 + Math.min(a.importance, b.importance))) / (0.4 + contact);
  }

  /** Joins the two neighbours that lose least, again and again, down to `target` regions. */
  reduce(target: number) {
    const cheapest = new Map<number, { with: number; loss: number }>();
    const consider = (i: number) => {
      const patch = this.patches[i]!;
      let best = { with: -1, loss: Infinity };
      for (const [j, border] of patch.borders) {
        const loss = this.loss(patch, this.patches[j]!, border);
        if (loss < best.loss) best = { with: j, loss };
      }
      cheapest.set(i, best);
    };
    this.patches.forEach((patch, i) => patch && consider(i));
    while (this.alive > target) {
      let pick = -1;
      let least = Infinity;
      for (const [i, { loss }] of cheapest) {
        if (loss < least) {
          least = loss;
          pick = i;
        }
      }
      if (pick < 0) break;
      const other = cheapest.get(pick)!.with;
      this.join(pick, other);
      cheapest.delete(other);
      consider(pick);
      for (const neighbour of this.patches[pick]!.borders.keys()) consider(neighbour);
    }
  }

  /** Where a region that is too small belongs: like colour, a weak edge, a long shared border. */
  home(i: number): { index: number; contrast: number } | null {
    const patch = this.patches[i]!;
    let best: { index: number; contrast: number } | null = null;
    let least = Infinity;
    for (const [j, border] of patch.borders) {
      const contrast = difference(patch.lab, this.patches[j]!.lab);
      const loss = (contrast + 0.3 * (border.strength / border.length) + 2) / (0.15 + border.length / Math.sqrt(patch.size));
      if (loss < least) {
        least = loss;
        best = { index: j, contrast };
      }
    }
    return best;
  }
}

/** Two palette colours closer than this look the same as paint. */
const SAME_COLOR = 4.2;

/** k-means over regions (not pixels), so a small but distinct colour is kept. */
export function choosePalette(patches: Patch[], wanted: number): { colors: Lab[]; nearest: (patch: Patch) => number } {
  type Spot = { p: Lab; weight: number };
  const scaled = (lab: Lab): Lab => [LIGHT * lab[0], HUE * lab[1], HUE * lab[2]];
  const gap = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const spots: Spot[] = patches.map((patch) => ({
    p: scaled(patch.lab),
    weight: Math.sqrt(patch.size) * (0.35 + patch.importance),
  }));

  let centres: Lab[] = [spots.reduce((a, b) => (b.weight > a.weight ? b : a)).p];
  while (centres.length < Math.min(wanted, spots.length)) {
    let next = spots[0];
    let most = -1;
    for (const spot of spots) {
      const d = Math.min(...centres.map((c) => gap(spot.p, c))) * Math.sqrt(spot.weight);
      if (d > most) {
        most = d;
        next = spot;
      }
    }
    centres.push(next.p);
  }

  const closest = (p: Lab) => {
    let best = 0;
    for (let i = 1; i < centres.length; i++) if (gap(p, centres[i]) < gap(p, centres[best])) best = i;
    return best;
  };
  const settle = () => {
    for (let round = 0; round < 25; round++) {
      const sums = centres.map(() => [0, 0, 0, 0]);
      for (const { p, weight } of spots) {
        const sum = sums[closest(p)];
        for (let c = 0; c < 3; c++) sum[c] += p[c] * weight;
        sum[3] += weight;
      }
      centres = sums.filter((sum) => sum[3] > 0).map((sum): Lab => [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]]);
    }
  };
  settle();

  for (;;) {
    let pair: [number, number] | null = null;
    let least = SAME_COLOR ** 2;
    for (let i = 0; i < centres.length; i++) {
      for (let j = 0; j < i; j++) {
        const d = gap(centres[i], centres[j]);
        if (d < least) {
          least = d;
          pair = [i, j];
        }
      }
    }
    if (!pair) break;
    const [i, j] = pair;
    centres[j] = centres[j].map((v, c) => (v + centres[i][c]) / 2) as Lab;
    centres.splice(i, 1);
    settle();
  }

  return {
    colors: centres.map((c): Lab => [c[0] / LIGHT, c[1] / HUE, c[2] / HUE]),
    nearest: (patch) => closest(scaled(patch.lab)),
  };
}
