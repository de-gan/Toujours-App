"use client";

/**
 * A wrapped present, drawn 100 units wide. Four shapes (so the pile under
 * the tree looks natural), eight papers (wrappings.ts), and an opened state
 * with the lid lifted and light inside. The parts are exported separately so
 * the opening animation can move the lid and the bow on their own.
 */
import { useId } from "react";
import { cn } from "@/lib/utils";
import { PAPERS, isChristmasWrapping, type ChristmasWrapping } from "./wrappings";

export type PresentShape = "cube" | "wide" | "tall" | "flat";

export const SHAPE_HEIGHT: Record<PresentShape, number> = { cube: 96, wide: 72, tall: 124, flat: 54 };

const BOW = 17;
const LID = 13;

export function geometry(shape: PresentShape) {
  const height = SHAPE_HEIGHT[shape];
  return {
    height,
    lidTop: BOW,
    bodyTop: BOW + LID - 2,
    bodyBottom: height - 4,
  };
}

const paperOf = (wrapping: string | null) =>
  PAPERS[isChristmasWrapping(wrapping) ? wrapping : ("burgundy_gold" satisfies ChristmasWrapping)];

/** The paper's decoration, as a pattern with an id unique to this present. */
export function PaperDefs({ id, wrapping }: { id: string; wrapping: string | null }) {
  const p = paperOf(wrapping);
  const c = p.motifColor;
  return (
    <defs>
      <pattern id={`${id}-motif`} width="14" height="14" patternUnits="userSpaceOnUse">
        <rect width="14" height="14" fill={p.paper} />
        {p.motif === "dots" ? <circle cx="7" cy="7" r="1.3" fill={c} /> : null}
        {p.motif === "flakes" ? (
          <g stroke={c} strokeWidth="0.8" strokeLinecap="round">
            <path d="M7,3.5 V10.5 M3.8,5.2 L10.2,8.8 M3.8,8.8 L10.2,5.2" />
          </g>
        ) : null}
        {p.motif === "stars" ? (
          <path d="M7,4 L7.9,6.2 10.2,6.3 8.4,7.7 9,10 7,8.7 5,10 5.6,7.7 3.8,6.3 6.1,6.2 Z" fill={c} opacity={0.85} />
        ) : null}
        {p.motif === "plaid" ? (
          <g>
            <rect x="0" y="5" width="14" height="3" fill={c} opacity={0.35} />
            <rect x="5" y="0" width="3" height="14" fill={c} opacity={0.35} />
            <path d="M0,11.5 H14 M11.5,0 V14" stroke="#efe5d1" strokeOpacity={0.3} strokeWidth="0.7" />
          </g>
        ) : null}
        {p.motif === "stripes" ? <path d="M-2,16 L16,-2 M-2,9 L9,-2 M5,16 L16,5" stroke={c} strokeWidth="2.2" /> : null}
        {p.motif === "fibre" ? (
          <path d="M1,3 q3,-1 6,0 M8,10 q3,1 5,-0.5 M2,12 q2,-1 4,0" stroke={c} strokeWidth="0.6" fill="none" />
        ) : null}
      </pattern>
      <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity={p.motif === "sheen" ? 0.28 : 0.12} />
        <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="1" stopColor="#000000" stopOpacity="0.12" />
      </linearGradient>
      <radialGradient id={`${id}-inner`} cx="0.5" cy="1" r="0.5">
        <stop offset="0" stopColor="#fff3cf" stopOpacity="0.9" />
        <stop offset="0.45" stopColor="#ffd58a" stopOpacity="0.35" />
        <stop offset="1" stopColor="#ffd58a" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

export function Body({ id, wrapping, shape }: { id: string; wrapping: string | null; shape: PresentShape }) {
  const p = paperOf(wrapping);
  const g = geometry(shape);
  const h = g.bodyBottom - g.bodyTop;
  return (
    <g>
      <ellipse cx={50} cy={g.bodyBottom + 1} rx={48} ry={3.5} fill="#0a0604" opacity={0.45} />
      <rect x={6} y={g.bodyTop} width={88} height={h} fill={`url(#${id}-motif)`} />
      <rect x={78} y={g.bodyTop} width={16} height={h} fill={p.shade} opacity={0.75} />
      <rect x={6} y={g.bodyTop} width={88} height={h} fill={`url(#${id}-sheen)`} />
      <rect x={45} y={g.bodyTop} width={10} height={h} fill={p.ribbon} />
      <rect x={52} y={g.bodyTop} width={3} height={h} fill={p.ribbonShade} />
    </g>
  );
}

export function Lid({ id, wrapping }: { id: string; wrapping: string | null }) {
  const p = paperOf(wrapping);
  return (
    <g>
      <rect x={2} y={BOW} width={96} height={LID} rx={1.5} fill={`url(#${id}-motif)`} />
      <rect x={80} y={BOW} width={18} height={LID} fill={p.shade} opacity={0.75} />
      <rect x={2} y={BOW} width={96} height={LID} rx={1.5} fill={`url(#${id}-sheen)`} />
      <rect x={2} y={BOW + LID - 2.5} width={96} height={2.5} fill="#000" opacity={0.18} />
      <rect x={45} y={BOW} width={10} height={LID} fill={p.ribbon} />
      <rect x={52} y={BOW} width={3} height={LID} fill={p.ribbonShade} />
    </g>
  );
}

export function Bow({ wrapping }: { wrapping: string | null }) {
  const p = paperOf(wrapping);
  return (
    <g>
      {p.sprig ? (
        <g transform="translate(66 15)">
          <path d="M0,0 C6,-8 16,-7 20,-2 C14,-1 10,4 0,0 Z" fill="#2c4a33" />
          <path d="M0,0 C-2,-9 4,-16 10,-17 C8,-11 8,-6 0,0 Z" fill="#3d5e44" />
          <circle cx={-1} cy={-2} r={2.6} fill="#9b2d3d" />
          <circle cx={3} cy={-4.5} r={2.2} fill="#b13a4b" />
        </g>
      ) : null}
      <path d="M50,17 C38,2 22,4 28,14 C32,20 44,19 50,17 Z" fill={p.ribbon} />
      <path d="M50,17 C62,2 78,4 72,14 C68,20 56,19 50,17 Z" fill={p.ribbon} />
      <path d="M50,17 C40,9 32,9 32,13 M50,17 C60,9 68,9 68,13" stroke={p.ribbonShade} strokeWidth={1.4} fill="none" />
      <path d="M48,18 L40,31 M52,18 L60,31" stroke={p.ribbon} strokeWidth={4} strokeLinecap="round" />
      <ellipse cx={50} cy={17} rx={5} ry={4} fill={p.ribbonShade} />
    </g>
  );
}

/** Light rising from an opened box. */
export function InnerLight({ id, shape }: { id: string; shape: PresentShape }) {
  const g = geometry(shape);
  const top = g.bodyTop;
  // The open box: a shadowed rim, and light rising from it (never over the front).
  return (
    <g>
      <rect x={6} y={top} width={88} height={3} fill="#1a0f08" opacity={0.55} />
      <path d={`M2,${top + 1} A48,30 0 0 1 98,${top + 1} Z`} fill={`url(#${id}-inner)`} />
    </g>
  );
}

export function PresentArt({
  wrapping,
  shape = "cube",
  opened = false,
  className,
}: {
  wrapping: string | null;
  shape?: PresentShape;
  opened?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const g = geometry(shape);
  return (
    // The lifted lid draws above the box (overflow), so the box keeps its footprint.
    <svg viewBox={`0 0 100 ${g.height}`} className={cn("block overflow-visible", className)} aria-hidden>
      <PaperDefs id={id} wrapping={wrapping} />
      <Body id={id} wrapping={wrapping} shape={shape} />
      {opened ? <InnerLight id={id} shape={shape} /> : null}
      <g transform={opened ? "translate(-6 -12) rotate(-9 4 30)" : undefined}>
        <Lid id={id} wrapping={wrapping} />
        <Bow wrapping={wrapping} />
      </g>
    </svg>
  );
}
