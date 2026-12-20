/**
 * Pieces more than one room uses: windows, doors, lamps, a fire, and the
 * fabric fills a finish gives a chair, a cloth or a quilt. Each takes its
 * renovation state and draws itself in it.
 */
import type { ReactNode } from "react";
import type { HouseCategory } from "../../constants";
import type { RoomLook } from "../../house/look";
import styles from "./house.module.css";
import { Cobweb, Ivy, OutsideView, r1 } from "./shell";
import { LIGHT, NEGLECT, type GlassLook, type TextileLook } from "./looks";

/* --------------------------------------------------------------- fabric */

/** A fill for fabric: plain, or the finish's pattern. Returns the fill to use. */
export function FabricDefs({ id, look }: { id: string; look: TextileLook }) {
  if (look.pattern === "gingham") {
    return (
      <pattern id={id} width={16} height={16} patternUnits="userSpaceOnUse">
        <rect width={16} height={16} fill={look.accent} />
        <rect width={8} height={16} fill={look.main} opacity={0.55} />
        <rect width={16} height={8} fill={look.main} opacity={0.55} />
      </pattern>
    );
  }
  if (look.pattern === "damask") {
    return (
      <pattern id={id} width={28} height={28} patternUnits="userSpaceOnUse">
        <rect width={28} height={28} fill={look.main} />
        <path d="M14,4C18,9 18,12 14,14C10,12 10,9 14,4ZM14,24C10,19 10,16 14,14C18,16 18,19 14,24Z" fill={look.accent} opacity={0.4} />
      </pattern>
    );
  }
  return null;
}
export const fabricFill = (id: string, look: TextileLook) => (look.pattern ? `url(#${id})` : look.main);

/* --------------------------------------------------------------- glass */

function Leading({ x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }) {
  const lines: ReactNode[] = [];
  const step = 26;
  for (let d = -(y1 - y0); d < x1 - x0; d += step) {
    lines.push(<path key={`a${d}`} d={`M${x0 + d},${y0}l${y1 - y0},${y1 - y0}`} />);
    lines.push(<path key={`b${d}`} d={`M${x0 + d + (y1 - y0)},${y0}l${-(y1 - y0)},${y1 - y0}`} />);
  }
  return (
    <g stroke="#5b5b60" strokeWidth={1.6} opacity={0.75}>
      {lines}
    </g>
  );
}

/** A stained-glass butterfly, centred in (cx, cy). */
export function ButterflyGlass({ cx, cy, s }: { cx: number; cy: number; s: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`} stroke="#4a4a52" strokeWidth={1.4}>
      <path d="M0,-2C-10,-22 -34,-26 -36,-10C-38,4 -18,6 0,2Z" fill="#6f9ccf" opacity={0.92} />
      <path d="M0,-2C10,-22 34,-26 36,-10C38,4 18,6 0,2Z" fill="#6f9ccf" opacity={0.92} />
      <path d="M0,2C-14,6 -28,16 -22,26C-16,34 -4,22 0,8Z" fill="#9cc0e4" opacity={0.92} />
      <path d="M0,2C14,6 28,16 22,26C16,34 4,22 0,8Z" fill="#9cc0e4" opacity={0.92} />
      <path d="M0,-14V22" stroke="#3d3a38" strokeWidth={3} />
      <circle cx={-22} cy={-12} r={4} fill="#d8bb76" />
      <circle cx={22} cy={-12} r={4} fill="#d8bb76" />
    </g>
  );
}

/* -------------------------------------------------------------- windows */

/**
 * A casement window in the back wall: frame, sill, panes and the garden
 * behind. Found: grimy glass, a crack, the lower panes boarded, ivy in at
 * the corner. Restored: clear, leaded or with its butterfly.
 */
export function Casement({
  id,
  x0,
  y0,
  x1,
  y1,
  cols,
  rows,
  restored,
  glass,
  frame = "#efe8da",
  frameShade = "#d9d0bf",
  sill,
  open = false,
}: {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cols: number;
  rows: number;
  restored: boolean;
  glass: GlassLook;
  frame?: string;
  frameShade?: string;
  sill?: ReactNode;
  /** Restored and opened (house_set "window"): the two leaves swing out. */
  open?: boolean;
}) {
  const t = 14;
  const ix0 = x0 + t;
  const iy0 = y0 + t;
  const ix1 = x1 - t;
  const iy1 = y1 - t;
  const pw = (ix1 - ix0) / cols;
  const ph = (iy1 - iy0) / rows;
  return (
    <g>
      {/* the reveal, deep in an old wall */}
      <rect x={x0 - 10} y={y0 - 10} width={x1 - x0 + 20} height={y1 - y0 + 20} fill="#000" opacity={0.08} />
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={restored ? frame : "#d8d0bd"} />
      <rect x={x1 - 8} y={y0} width={8} height={y1 - y0} fill={restored ? frameShade : "#c4bba6"} />
      <OutsideView id={id} clip={<rect x={ix0} y={iy0} width={ix1 - ix0} height={iy1 - iy0} />} left={ix0} right={ix1} top={iy0} bottom={iy1} />
      {restored && open ? <OpenLeaves x0={ix0} y0={iy0} x1={ix1} y1={iy1} frame={frame} glass={glass} /> : null}
      {restored && !open && glass === "leaded" ? (
        <g clipPath={`url(#${id}-clip)`}>
          <Leading x0={ix0} y0={iy0} x1={ix1} y1={iy1} />
        </g>
      ) : null}
      {restored && !open && glass === "butterfly" ? (
        <g clipPath={`url(#${id}-clip)`}>
          <rect x={ix0} y={iy0} width={ix1 - ix0} height={ph * 0.42} fill="#d8bb76" opacity={0.28} />
          <ButterflyGlass cx={(ix0 + ix1) / 2} cy={iy0 + ph * 0.62} s={Math.min(pw, ph) / 90} />
        </g>
      ) : null}
      {restored && open ? null : restored ? (
        <path d={`M${ix0 + 10},${iy0 + 36}l30,-26M${ix0 + pw + 12},${iy0 + 40}l22,-20`} stroke="#ffffff" strokeWidth={3} opacity={0.35} strokeLinecap="round" />
      ) : (
        <g>
          <rect x={ix0} y={iy0} width={ix1 - ix0} height={iy1 - iy0} fill="#cfc6b0" opacity={0.5} />
          <path d={`M${ix0 + pw * 1.3},${iy0 + 10}l14,30l-10,22l18,26M${ix0 + pw * 1.3 + 14},${iy0 + 40}l20,-6`} stroke="#f5f2ea" strokeWidth={1.4} fill="none" />
        </g>
      )}
      {/* glazing bars (an open window shows its leaves instead) */}
      {(open && restored ? [] : Array.from({ length: cols - 1 })).map((_, i) => (
        <rect key={`c${i}`} x={r1(ix0 + pw * (i + 1) - 3)} y={iy0} width={6} height={iy1 - iy0} fill={restored ? frame : "#cbc2ad"} />
      ))}
      {(open && restored ? [] : Array.from({ length: rows - 1 })).map((_, i) => (
        <rect key={`r${i}`} x={ix0} y={r1(iy0 + ph * (i + 1) - 3)} width={ix1 - ix0} height={6} fill={restored ? frame : "#cbc2ad"} />
      ))}
      {/* sill */}
      <rect x={x0 - 16} y={y1} width={x1 - x0 + 32} height={16} fill={restored ? frame : "#c9bea6"} />
      <rect x={x0 - 16} y={y1 + 12} width={x1 - x0 + 32} height={6} fill="#000" opacity={0.12} />
      {restored ? (
        sill
      ) : (
        <g>
          {/* boards across the broken lower panes */}
          <g transform={`rotate(-4 ${ix0 + pw} ${iy1 - ph / 2})`}>
            <rect x={ix0 - 6} y={iy1 - ph * 0.8} width={pw * 2 + 12} height={24} fill="#a08868" />
            <rect x={ix0 - 6} y={iy1 - ph * 0.8 + 18} width={pw * 2 + 12} height={6} fill="#86704f" />
            <rect x={ix0 + 4} y={iy1 - ph * 0.42} width={pw * 2 - 10} height={22} fill="#97805f" />
            {[ix0 + 6, ix0 + pw * 2 - 4].map((x) => (
              <circle key={x} cx={x} cy={iy1 - ph * 0.8 + 11} r={2} fill="#5b4a36" />
            ))}
          </g>
          <Ivy x={x1 - 6} y={y0 - 6} dir={-1} length={7} seed={x0} />
          <Cobweb x={ix0} y={iy0} size={42} />
          {/* an old pot with a dry stalk */}
          <path d={`M${x0 + 20},${y1}l6,-26h30l6,26Z`} fill="#a0634a" />
          <path d={`M${x0 + 40},${y1 - 26}c-4,-20 6,-26 2,-44M${x0 + 42},${y1 - 50}c8,-6 12,-2 14,2`} stroke="#8a7a58" strokeWidth={2} fill="none" />
        </g>
      )}
    </g>
  );
}

/**
 * A casement opened: the opening is clear to the garden, and each leaf,
 * hinged at the side, is seen edge-on against the reveal.
 */
function OpenLeaves({ x0, y0, x1, y1, frame, glass }: { x0: number; y0: number; x1: number; y1: number; frame: string; glass: GlassLook }) {
  const h = y1 - y0;
  const leaf = Math.min(84, (x1 - x0) * 0.26);
  const pane = glass === "butterfly" ? "#d8c79a" : "#dfeaf0";
  return (
    <g>
      {[
        { at: x0, dir: 1 },
        { at: x1, dir: -1 },
      ].map(({ at, dir }) => (
        <g key={at}>
          <path d={`M${at},${y0}L${at + dir * leaf},${y0 - 10}V${y1 + 10}L${at},${y1}Z`} fill={frame} />
          <path d={`M${at + dir * 6},${y0 + 8}L${at + dir * (leaf - 6)},${y0 - 1}V${y1 + 1}L${at + dir * 6},${y1 - 8}Z`} fill={pane} opacity={0.75} />
          <path d={`M${at + dir * 6},${y0 + h / 2}L${at + dir * (leaf - 6)},${y0 + h / 2}`} stroke={frame} strokeWidth={4} />
          {glass === "leaded" ? <path d={`M${at + dir * 8},${y0 + 20}L${at + dir * (leaf - 8)},${y0 + h * 0.4}`} stroke="#5b5b60" strokeWidth={1} opacity={0.6} /> : null}
        </g>
      ))}
      {/* the latch, hanging free */}
      <path d={`M${(x0 + x1) / 2 - 12},${y1 - 4}h24`} stroke="#8a7a58" strokeWidth={3} strokeLinecap="round" opacity={0.6} />
    </g>
  );
}

/** A geranium in a pot, for a restored sill. */
export function Geranium({ x, y, color = "#d0545a" }: { x: number; y: number; color?: string }) {
  return (
    <g>
      <path d={`M${x - 18},${y}l5,-26h26l5,26Z`} fill="#b96a4c" />
      <path d={`M${x + 5},${y - 26}h8l5,26h-8Z`} fill="#9c573d" />
      {[
        [-14, -40, 12],
        [6, -46, 13],
        [-2, -32, 11],
        [16, -34, 10],
      ].map(([dx, dy, r], i) => (
        <circle key={i} cx={x + dx} cy={y + dy} r={r} fill={i % 2 ? "#5f8a55" : "#47664a"} />
      ))}
      {[
        [-8, -52],
        [10, -56],
        [0, -46],
      ].map(([dx, dy], i) => (
        <circle key={`f${i}`} cx={x + dx} cy={y + dy} r={6} fill={color} />
      ))}
    </g>
  );
}

/* ---------------------------------------------------------------- doors */

/**
 * A plank door in the back wall. Found: faded, flaking, stuck, a web in the
 * corner and leaves blown against it. Restored: painted, with its knob. A
 * `glazed` door (the kitchen's) shows the garden through its top half.
 */
export function PlankDoor({
  id,
  x0,
  y0,
  x1,
  y1,
  restored,
  color,
  shade,
  glazed = false,
}: {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  restored: boolean;
  color: string;
  shade: string;
  glazed?: boolean;
}) {
  const w = x1 - x0;
  const face = restored ? color : "#8e978a";
  const faceShade = restored ? shade : "#7c8578";
  const g0 = y0 + 24;
  const g1 = y0 + (y1 - y0) * 0.42;
  return (
    <g>
      {/* frame */}
      <rect x={x0 - 14} y={y0 - 14} width={w + 28} height={y1 - y0 + 14} fill={restored ? "#6b5039" : "#7a6a58"} />
      <rect x={x0} y={y0} width={w} height={y1 - y0} fill={face} />
      <rect x={x0 + w * 0.72} y={y0} width={w * 0.28} height={y1 - y0} fill={faceShade} />
      {[0.25, 0.5, 0.75].map((t) => (
        <path key={t} d={`M${r1(x0 + w * t)},${y0}V${y1}`} stroke="#000" strokeOpacity={0.12} strokeWidth={2} />
      ))}
      {glazed ? (
        <g>
          <OutsideView id={id} clip={<rect x={x0 + 14} y={g0} width={w - 28} height={g1 - g0} />} left={x0 + 14} right={x1 - 14} top={g0} bottom={g1} />
          <rect x={x0 + w / 2 - 3} y={g0} width={6} height={g1 - g0} fill={face} />
          {!restored ? <rect x={x0 + 14} y={g0} width={w - 28} height={g1 - g0} fill="#cfc6b0" opacity={0.55} /> : null}
        </g>
      ) : (
        <>
          <rect x={x0 + 10} y={y0 + 40} width={w - 20} height={10} fill="#3d3a38" opacity={0.6} />
          <rect x={x0 + 10} y={y1 - 80} width={w - 20} height={10} fill="#3d3a38" opacity={0.6} />
        </>
      )}
      <circle cx={x1 - 20} cy={(y0 + y1) / 2 + 20} r={6} fill={restored ? "#c49a4a" : "#7b6f5c"} />
      {restored ? (
        <>
          <path d={`M${x1 - 26},${(y0 + y1) / 2 + 18}l-4,4`} stroke="#fff" strokeOpacity={0.4} strokeWidth={2} />
          {/* a doormat */}
          <path d={`M${x0 - 6},${y1 + 4}h${w + 12}l14,26h${-(w + 40)}Z`} fill="#a1835a" />
          <path d={`M${x0 - 10},${y1 + 12}h${w + 20}`} stroke="#8a6d47" strokeWidth={2} />
        </>
      ) : (
        <g>
          {[
            [0.2, 0.3, 16, 10],
            [0.55, 0.62, 22, 12],
            [0.3, 0.8, 18, 9],
            [0.7, 0.18, 14, 8],
          ].map(([u, v, ww, hh], i) => (
            <rect key={i} x={r1(x0 + w * u)} y={r1(y0 + (y1 - y0) * v)} width={ww} height={hh} rx={3} fill="#a88a68" />
          ))}
          <Cobweb x={x0} y={y0} size={40} />
          {[0, 18, 40, 66].map((dx, i) => (
            <ellipse key={dx} cx={x0 + dx + 10} cy={y1 + 6 + (i % 2) * 4} rx={10} ry={4} fill={i % 2 ? "#b8904e" : "#9aa060"} transform={`rotate(${i * 30 - 20} ${x0 + dx + 10} ${y1 + 6})`} />
          ))}
        </g>
      )}
    </g>
  );
}

/* ---------------------------------------------------------------- lamps */

/** A paper lantern on its cord, or just the bare hook before it is hung. */
export function PaperLamp({ x, top, y, hung, on }: { x: number; top: number; y: number; hung: boolean; on: boolean }) {
  if (!hung) {
    return (
      <g>
        <circle cx={x} cy={top + 6} r={5} fill="#5b4632" />
        <path d={`M${x},${top + 10}q6,14 -2,26`} stroke="#3d3a38" strokeWidth={2} fill="none" />
      </g>
    );
  }
  return (
    <g>
      <path d={`M${x},${top}V${y - 40}`} stroke="#3d3a38" strokeWidth={2} />
      <circle cx={x} cy={y} r={40} fill={on ? "#fff3d2" : "#f1e8d4"} className={styles.glow} />
      <path d={`M${x - 40},${y}a40,40 0 0 0 80,0`} fill={on ? "#ffe4a6" : "#e3d8c1"} className={styles.glow} />
      {[-24, -8, 8, 24].map((dy) => (
        <path key={dy} d={`M${r1(x - Math.sqrt(1600 - dy * dy))},${y + dy}h${r1(2 * Math.sqrt(1600 - dy * dy))}`} stroke="#cdbf9f" strokeWidth={1.2} />
      ))}
      <rect x={x - 8} y={y - 44} width={16} height={6} fill="#8a7a5c" />
    </g>
  );
}

/** An enamel shade, the kitchen's. */
export function EnamelLamp({ x, top, y, hung, on }: { x: number; top: number; y: number; hung: boolean; on: boolean }) {
  if (!hung) {
    return (
      <g>
        <circle cx={x} cy={top + 6} r={5} fill="#5b4632" />
        <path d={`M${x},${top + 10}q-6,12 2,22`} stroke="#3d3a38" strokeWidth={2} fill="none" />
      </g>
    );
  }
  return (
    <g>
      <path d={`M${x},${top}V${y - 30}`} stroke="#3d3a38" strokeWidth={2} />
      <path d={`M${x - 12},${y - 30}h24l34,40h-92Z`} fill="#3f5f47" />
      <path d={`M${x + 4},${y - 30}h8l34,40h-22Z`} fill="#34503b" />
      <ellipse cx={x} cy={y + 10} rx={46} ry={8} fill={on ? "#fff3d2" : "#e8e2d4"} className={styles.glow} />
    </g>
  );
}

/** Warm light around a lamp or a fire, for the lights layer. */
export function Glow({ id, cx, cy, r, strength = 0.8 }: { id: string; cx: number; cy: number; r: number; strength?: number }) {
  return (
    <g>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={LIGHT} stopOpacity={strength} />
          <stop offset="0.45" stopColor={LIGHT} stopOpacity={strength * 0.35} />
          <stop offset="1" stopColor={LIGHT} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id})`} />
    </g>
  );
}

/* ---------------------------------------------------------------- fire */

export function Flames({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx={w * 0.55} ry={8} fill="#ff9a3c" opacity={0.85} className={styles.ember} />
      <path className={styles.flame} d={`M${x - w * 0.4},${y}C${x - w * 0.5},${y - 30} ${x - w * 0.2},${y - 40} ${x - w * 0.18},${y - 70}C${x - w * 0.02},${y - 46} ${x + w * 0.05},${y - 30} ${x},${y}Z`} fill="#f28a2e" />
      <path className={styles.flame} d={`M${x - w * 0.15},${y}C${x - w * 0.25},${y - 40} ${x + w * 0.05},${y - 60} ${x + w * 0.06},${y - 96}C${x + w * 0.28},${y - 60} ${x + w * 0.32},${y - 30} ${x + w * 0.2},${y}Z`} fill="#f7b347" />
      <path className={styles.flame} d={`M${x + w * 0.1},${y}C${x + w * 0.12},${y - 26} ${x + w * 0.3},${y - 36} ${x + w * 0.34},${y - 58}C${x + w * 0.48},${y - 34} ${x + w * 0.5},${y - 14} ${x + w * 0.42},${y}Z`} fill="#ffd36b" />
    </g>
  );
}

/** Logs in a grate. */
export function Logs({ x, y, w, burnt = false }: { x: number; y: number; w: number; burnt?: boolean }) {
  return (
    <g>
      <rect x={x - w / 2} y={y - 12} width={w} height={14} rx={7} fill={burnt ? "#4a3a30" : "#7a5a3c"} transform={`rotate(-6 ${x} ${y})`} />
      <rect x={x - w / 2 + 8} y={y - 22} width={w - 16} height={13} rx={6.5} fill={burnt ? "#3d3029" : "#8a6847"} transform={`rotate(7 ${x} ${y})`} />
      <circle cx={x - w / 2 + 6} cy={y - 6} r={6} fill={burnt ? "#5a4a40" : "#c8a476"} />
      <circle cx={x + w / 2 - 6} cy={y - 16} r={5.5} fill={burnt ? "#5a4a40" : "#c8a476"} />
    </g>
  );
}

/** Ash and a cold grate. */
export function Ash({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y - 4} rx={w / 2} ry={10} fill="#8a857c" />
      <ellipse cx={x - 10} cy={y - 8} rx={w / 4} ry={6} fill="#a09a90" />
      <Logs x={x + 6} y={y - 6} w={w * 0.5} burnt />
    </g>
  );
}

/** A dust sheet thrown over something tall (path given), with its folds. */
export function DustSheet({ d, folds }: { d: string; folds: string }) {
  return (
    <g>
      <path d={d} fill={NEGLECT.sheet} />
      <path d={folds} stroke={NEGLECT.sheetShade} strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.9} />
    </g>
  );
}

/* ---------------------------------------------------------- feedback */

/**
 * One renovation category's drawing. When it was just restored (`fresh`)
 * it is drawn anew and settles in; otherwise it simply stands.
 */
export function Part({ fresh, step, children }: { fresh: boolean; step: number; children: ReactNode }) {
  return (
    <g>
      <g key={step} className={fresh ? styles.appear : undefined}>
        {children}
      </g>
    </g>
  );
}

/** What every room's drawing is given. */
export type RoomArtProps = {
  look: RoomLook;
  /** A fire burning in the hearth right now. */
  burning: boolean;
  /** The kettle just put on (steam, for a moment). */
  kettle?: boolean;
  /** Categories restored a moment ago, to settle in. */
  fresh?: ReadonlySet<HouseCategory>;
  /** Keeps SVG ids apart when one page draws a room more than once (the design page). */
  uid?: string;
  /** The window opened (house_set "window"). */
  windowOpen?: boolean;
};
