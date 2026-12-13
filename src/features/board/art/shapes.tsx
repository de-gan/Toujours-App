/**
 * Shapes and doodles, drawn a little by hand: lines wander slightly, corners
 * are not quite square. Paths are written in a 0–1 box and scaled to the
 * element's real size, so a stretched rectangle keeps an even line.
 */
import { memo } from "react";
import { FILLABLE_SHAPES, type ShapeKey } from "../constants";

/** Normalised paths (absolute commands, "x y" pairs separated by spaces). */
const PATHS: Record<ShapeKey, string> = {
  heart:
    "M0.5 0.93 C0.2 0.72 0.03 0.52 0.05 0.3 C0.07 0.1 0.3 0.01 0.5 0.22 C0.7 0.01 0.93 0.1 0.95 0.3 C0.97 0.52 0.8 0.72 0.5 0.93 Z",
  star: "M0.5 0.03 L0.62 0.35 L0.97 0.37 L0.7 0.59 L0.8 0.95 L0.5 0.75 L0.2 0.95 L0.3 0.59 L0.03 0.37 L0.38 0.35 Z",
  circle:
    "M0.5 0.02 C0.78 0.02 0.98 0.24 0.98 0.51 C0.98 0.78 0.77 0.98 0.5 0.98 C0.22 0.98 0.02 0.77 0.02 0.5 C0.02 0.23 0.23 0.02 0.5 0.02 Z",
  rectangle: "M0.02 0.035 L0.975 0.02 L0.98 0.97 L0.025 0.98 Z",
  arrow: "M0.03 0.6 C0.3 0.42 0.58 0.62 0.93 0.47 M0.74 0.22 L0.94 0.46 L0.71 0.73",
  line: "M0.01 0.52 C0.3 0.47 0.7 0.53 0.99 0.48",
  squiggle: "M0.02 0.5 C0.1 0.1 0.2 0.1 0.27 0.5 C0.34 0.9 0.44 0.9 0.51 0.5 C0.58 0.1 0.68 0.1 0.75 0.5 C0.82 0.9 0.92 0.9 0.98 0.5",
  sparkle:
    "M0.5 0.02 C0.54 0.36 0.64 0.46 0.98 0.5 C0.64 0.54 0.54 0.64 0.5 0.98 C0.46 0.64 0.36 0.54 0.02 0.5 C0.36 0.46 0.46 0.36 0.5 0.02 Z",
  scribble:
    "M0.56 0.07 C0.84 0.09 0.98 0.34 0.95 0.58 C0.91 0.84 0.64 0.97 0.41 0.94 C0.16 0.9 0.02 0.69 0.05 0.45 C0.08 0.19 0.32 0.04 0.6 0.1 C0.8 0.15 0.92 0.3 0.93 0.42",
};

/** Default size for each shape when it is added (board units). */
export const SHAPE_SIZE: Record<ShapeKey, { width: number; height: number }> = {
  heart: { width: 180, height: 166 },
  star: { width: 190, height: 180 },
  circle: { width: 240, height: 220 },
  rectangle: { width: 300, height: 200 },
  arrow: { width: 260, height: 110 },
  line: { width: 320, height: 40 },
  squiggle: { width: 300, height: 80 },
  sparkle: { width: 140, height: 140 },
  scribble: { width: 260, height: 220 },
};

/** Shapes that keep their proportions when resized. */
export const PROPORTIONAL_SHAPES: readonly ShapeKey[] = ["heart", "star", "sparkle"];

function scale(d: string, width: number, height: number, inset: number): string {
  const w = Math.max(1, width - inset * 2);
  const h = Math.max(1, height - inset * 2);
  return d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, x: string, y: string) =>
    `${(inset + Number(x) * w).toFixed(1)} ${(inset + Number(y) * h).toFixed(1)}`,
  );
}

export const ShapeArt = memo(function ShapeArt({
  shape,
  width,
  height,
  color,
  fill,
  stroke,
}: {
  shape: ShapeKey;
  width: number;
  height: number;
  color: string;
  fill: boolean;
  stroke: number;
}) {
  const closed = FILLABLE_SHAPES.includes(shape);
  const d = scale(PATHS[shape], width, height, stroke / 2 + 1);
  // Only the shape itself catches the pointer (see ItemView): the inside of a
  // closed one, filled or not, and just around the line of an open one.
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height="100%"
      aria-hidden
      className="pointer-events-none block overflow-visible"
    >
      <path
        d={d}
        fill={fill && closed ? color : "none"}
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        pointerEvents={closed ? "visible" : "none"}
      />
      {closed ? null : <HitLine d={d} width={stroke} />}
    </svg>
  );
});

/** A small icon of the shape for the picker. */
export function ShapeIcon({ shape }: { shape: ShapeKey }) {
  return (
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
      <path
        d={scale(PATHS[shape], 32, 32, 3)}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** An invisible, wider copy of a line to make it easy to grab with a finger. */
export function HitLine({ d, width }: { d: string; width: number }) {
  return (
    <path
      d={d}
      fill="none"
      stroke="transparent"
      strokeWidth={width + 28}
      strokeLinecap="round"
      strokeLinejoin="round"
      pointerEvents="stroke"
    />
  );
}
