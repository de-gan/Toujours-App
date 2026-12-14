/**
 * The arithmetic behind the games, kept apart from the components so it
 * can be tested: fair chance, shuffling, the puzzle's grid, where the
 * wheel stops.
 */
import type { PuzzleConfig } from "./schemas";

/** A fair random index in [0, count), from the browser's secure source (no modulo bias). */
export function randomIndex(count: number): number {
  if (count <= 1) return 0;
  const buffer = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / count) * count;
  do crypto.getRandomValues(buffer);
  while (buffer[0] >= limit);
  return buffer[0] % count;
}

/** A shuffled copy (Fisher–Yates). Never returns the original order when it can avoid it. */
export function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let attempt = 0; attempt < 5; attempt++) {
    for (let i = out.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    if (out.length < 2 || out.some((item, i) => item !== items[i])) break;
  }
  return out;
}

/** Pieces per side: fewer on a phone's narrow board, so each stays big enough to hold. */
export function puzzleGrid(difficulty: PuzzleConfig["difficulty"], wide: boolean): number {
  switch (difficulty) {
    case "easy":
      return 3;
    case "medium":
      return 4;
    case "hard":
      return wide ? 6 : 5;
  }
}

/**
 * The slot under a point on the board, or null off it. `x` and `y` are in
 * board pixels; the board is `size` pieces wide and high.
 */
export function slotAt(x: number, y: number, width: number, height: number, size: number): number | null {
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  return Math.floor(y / (height / size)) * size + Math.floor(x / (width / size));
}

/**
 * Where the wheel must turn to (degrees, clockwise, always forward) to
 * stop with segment `index` of `count` under the pointer at the top, after
 * a few full turns. `jitter` in [-0.5, 0.5] moves the stop within the
 * segment, away from its edges.
 */
export function wheelTarget(current: number, index: number, count: number, turns = 5, jitter = 0): number {
  const slice = 360 / count;
  const center = (index + 0.5) * slice + jitter * slice * 0.7;
  const wanted = (((-center - current) % 360) + 360) % 360;
  return current + turns * 360 + wanted;
}

/** Which segment sits under the pointer at a rotation. */
export function segmentAt(rotation: number, count: number): number {
  const slice = 360 / count;
  const angle = (((-rotation) % 360) + 360) % 360;
  return Math.floor(angle / slice) % count;
}

/** Share of a coating already scratched away, from the canvas's alpha channel (every `stride`th pixel). */
export function clearedFraction(alpha: Uint8ClampedArray, stride = 16): number {
  let cleared = 0;
  let total = 0;
  for (let i = 3; i < alpha.length; i += 4 * stride) {
    total++;
    if (alpha[i] < 64) cleared++;
  }
  return total === 0 ? 0 : cleared / total;
}

/** "1:05", "12:40", "1:02:03". */
export function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
