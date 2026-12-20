/**
 * The box every room is drawn in: ceiling, back and side walls, floor, and
 * the windows' view of the garden. Each surface is drawn in its renovation
 * state: found (step 0), half done (step 1) and restored (step 2, with its
 * finish). Pure SVG, no hooks: rooms compose these with their own fixtures.
 */
import type { ReactNode } from "react";
import { floorPoint, ROOM, SHELL } from "../../scene/house";
import styles from "./house.module.css";
import { NEGLECT, type FloorLook, type WallLook } from "./looks";

export const r1 = (n: number) => Math.round(n * 10) / 10;
const pt = (p: { x: number; y: number }) => `${r1(p.x)},${r1(p.y)}`;

/** A small, stable pseudo-random sequence, so details don't move between renders. */
export function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/* ---------------------------------------------------------------- walls */

/** The back wall's outline: a plain box, or under the eaves (the bedroom). */
export function backWallPath(attic: boolean): string {
  const { left, right, top, floor } = SHELL;
  if (!attic) return `M${left},${top}H${right}V${floor}H${left}Z`;
  return `M${left},310L470,${top}H1130L${right},310V${floor}H${left}Z`;
}

function WallPatterns({ id, look }: { id: string; look: WallLook }) {
  if (look.pattern === "sprig") {
    return (
      <pattern id={id} width={64} height={64} patternUnits="userSpaceOnUse">
        {[
          [16, 18],
          [48, 50],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M0,8C1,2 0,-4 -2,-9" stroke={look.ink} strokeWidth={1.4} fill="none" strokeLinecap="round" />
            <ellipse cx={-4} cy={-3} rx={3.4} ry={1.6} transform="rotate(-35 -4 -3)" fill={look.ink} />
            <ellipse cx={3} cy={-1} rx={3.4} ry={1.6} transform="rotate(30 3 -1)" fill={look.ink2} />
            <ellipse cx={-2.5} cy={-9} rx={2.6} ry={1.4} transform="rotate(-70 -2.5 -9)" fill={look.ink2} />
          </g>
        ))}
      </pattern>
    );
  }
  if (look.pattern === "wildrose") {
    return (
      <pattern id={id} width={96} height={96} patternUnits="userSpaceOnUse">
        <path d="M10,96C20,70 4,52 18,30S40,8 34,0M58,96C70,74 52,60 66,38S90,16 84,0" stroke={look.ink2} strokeWidth={1.6} fill="none" opacity={0.75} />
        {[
          [20, 34],
          [68, 82],
          [66, 40],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r={6} fill={look.ink} opacity={0.85} />
            <circle r={3} fill="#efc3c6" />
            <ellipse cx={8} cy={5} rx={4} ry={2} transform="rotate(30 8 5)" fill={look.ink2} />
            <ellipse cx={-8} cy={4} rx={4} ry={2} transform="rotate(-30 -8 4)" fill={look.ink2} />
          </g>
        ))}
      </pattern>
    );
  }
  if (look.pattern === "stars") {
    return (
      <pattern id={id} width={72} height={72} patternUnits="userSpaceOnUse">
        {[
          [14, 16, 5],
          [50, 46, 4],
          [30, 62, 3],
        ].map(([x, y, s], i) => (
          <path key={i} d={`M${x},${y - s}L${x + s * 0.3},${y - s * 0.3}L${x + s},${y}L${x + s * 0.3},${y + s * 0.3}L${x},${y + s}L${x - s * 0.3},${y + s * 0.3}L${x - s},${y}L${x - s * 0.3},${y - s * 0.3}Z`} fill={look.ink} />
        ))}
        <circle cx={58} cy={14} r={1.3} fill={look.ink2} />
        <circle cx={8} cy={44} r={1.1} fill={look.ink2} />
      </pattern>
    );
  }
  return null;
}

/**
 * The walls: old striped paper, peeling (0); bare plaster (1); painted or
 * papered (2+). The side walls take the shade of the same colour.
 */
export function Walls({ prefix, step, look, attic = false, trim }: { prefix: string; step: number; look: WallLook; attic?: boolean; trim: string }) {
  const back = backWallPath(attic);
  const leftWall = `M0,0L${SHELL.left},${SHELL.top}V${SHELL.floor}L0,${ROOM.height}Z`;
  const rightWall = `M${ROOM.width},0L${SHELL.right},${SHELL.top}V${SHELL.floor}L${ROOM.width},${ROOM.height}Z`;
  const patternId = `${prefix}-paper`;
  const rand = seeded(prefix.length * 97 + 11);

  let fill: string;
  let shade: string;
  let overlay: ReactNode = null;
  let defs: ReactNode = null;
  if (step === 0) {
    fill = NEGLECT.paper;
    shade = NEGLECT.paperShade;
    defs = (
      <pattern id={patternId} width={64} height={64} patternUnits="userSpaceOnUse">
        <rect width={22} height={64} fill={NEGLECT.paperStripe} opacity={0.55} />
        <rect x={30} width={2} height={64} fill={NEGLECT.paperStripe} opacity={0.5} />
        {[12, 44].map((y) => (
          <circle key={y} cx={11} cy={y} r={3.2} fill="#c09d8f" opacity={0.45} />
        ))}
      </pattern>
    );
    // Peeling at the seams, a stain from an old leak, all of it faded.
    const peels = [
      [250, 150, 70, 90],
      [560, 330, 60, 120],
      [1180, 120, 90, 70],
      [1370, 420, 60, 110],
      [880, 480, 70, 80],
    ];
    overlay = (
      <g>
        <rect x={SHELL.left} y={SHELL.top} width={SHELL.right - SHELL.left} height={SHELL.floor - SHELL.top} fill={`url(#${patternId})`} clipPath={`url(#${prefix}-back)`} />
        {peels.map(([x, y, w, h], i) => (
          <g key={i} clipPath={`url(#${prefix}-back)`}>
            <path d={`M${x},${y}h${w}l${-w * 0.2},${h * 0.6}l${-w * 0.3},${h * 0.4}l${-w * 0.4},${-h * 0.2}Z`} fill={NEGLECT.plaster} />
            <path d={`M${x + w},${y}q${6},${h * 0.3} ${-w * 0.2},${h * 0.6}`} stroke={NEGLECT.paperShade} strokeWidth={5} fill="none" />
          </g>
        ))}
        <path d="M1240,90c-30,40 10,70 -20,120c-20,30 30,60 0,90c-10,15 40,20 30,0c-10,-30 30,-40 20,-90c-5,-40 30,-60 20,-120z" fill={NEGLECT.stain} opacity={0.28} clipPath={`url(#${prefix}-back)`} />
      </g>
    );
  } else if (step === 1) {
    fill = NEGLECT.plaster;
    shade = NEGLECT.plasterDark;
    overlay = (
      <g clipPath={`url(#${prefix}-back)`}>
        {Array.from({ length: 16 }, (_, i) => {
          const x = SHELL.left + 40 + rand() * (SHELL.right - SHELL.left - 80);
          const y = SHELL.top + 30 + rand() * (SHELL.floor - SHELL.top - 80);
          return <ellipse key={i} cx={r1(x)} cy={r1(y)} rx={r1(30 + rand() * 60)} ry={r1(14 + rand() * 30)} fill={NEGLECT.plasterDark} opacity={0.35} />;
        })}
        <path d="M420,140l18,40l-10,30l22,46M1010,520l-14,-30l12,-26M300,470l20,-24l-6,-30" stroke="#b9a888" strokeWidth={1.4} fill="none" />
        {/* scraps of the old paper by the skirting */}
        <path d="M640,578l20,-26l16,10l-8,16Z M1220,578l14,-18l22,8l-6,10Z" fill={NEGLECT.paperStripe} opacity={0.8} />
      </g>
    );
  } else {
    fill = look.base;
    shade = look.shade;
    if (look.pattern) {
      defs = <WallPatterns id={patternId} look={look} />;
      overlay = <path d={back} fill={`url(#${patternId})`} />;
    }
  }

  return (
    <g>
      <defs>
        <clipPath id={`${prefix}-back`}>
          <path d={back} />
        </clipPath>
        {defs}
      </defs>
      <path d={leftWall} fill={shade} />
      <path d={rightWall} fill={shade} />
      {/* the corners, a touch darker */}
      <path d={`M${SHELL.left - 10},${SHELL.top + 6}L${SHELL.left},${SHELL.top}V${SHELL.floor}L${SHELL.left - 14},${SHELL.floor + 20}Z`} fill="#000" opacity={0.06} />
      <path d={`M${SHELL.right + 10},${SHELL.top + 6}L${SHELL.right},${SHELL.top}V${SHELL.floor}L${SHELL.right + 14},${SHELL.floor + 20}Z`} fill="#000" opacity={0.06} />
      <path d={back} fill={fill} />
      {overlay}
      {/* skirting */}
      <rect x={SHELL.left} y={SHELL.floor - 22} width={SHELL.right - SHELL.left} height={22} fill={step === 0 ? "#b5a98f" : trim} />
      <rect x={SHELL.left} y={SHELL.floor - 4} width={SHELL.right - SHELL.left} height={4} fill="#000" opacity={0.08} />
      <path d={`M0,${ROOM.height - 40}L${SHELL.left},${SHELL.floor - 22}V${SHELL.floor}L0,${ROOM.height}Z`} fill={step === 0 ? "#a99d84" : trim} opacity={0.9} />
      <path d={`M${ROOM.width},${ROOM.height - 40}L${SHELL.right},${SHELL.floor - 22}V${SHELL.floor}L${ROOM.width},${ROOM.height}Z`} fill={step === 0 ? "#a99d84" : trim} opacity={0.9} />
    </g>
  );
}

/* --------------------------------------------------------------- ceiling */

export function Ceiling({ color, attic = false }: { color: string; attic?: boolean }) {
  return (
    <g>
      <path d={`M0,0H${ROOM.width}L${SHELL.right},${SHELL.top}H${SHELL.left}Z`} fill={color} />
      <path d={`M${SHELL.left},${SHELL.top}H${SHELL.right}l-6,6H${SHELL.left + 6}Z`} fill="#000" opacity={0.07} />
      {attic ? (
        <>
          {/* the slopes of the roof, coming down to the walls */}
          <path d={`M${SHELL.left},${SHELL.top}L470,${SHELL.top}L${SHELL.left},310Z`} fill={color} />
          <path d={`M${SHELL.right},${SHELL.top}L1130,${SHELL.top}L${SHELL.right},310Z`} fill={color} />
          <path d={`M${SHELL.left},310L470,${SHELL.top}`} stroke="#000" strokeOpacity={0.1} strokeWidth={3} />
          <path d={`M${SHELL.right},310L1130,${SHELL.top}`} stroke="#000" strokeOpacity={0.1} strokeWidth={3} />
        </>
      ) : null}
    </g>
  );
}

/** Beams across the ceiling, from the front edge to the back wall. */
export function Beams({ color, shade, dusty }: { color: string; shade: string; dusty: boolean }) {
  const xs = [300, 560, 820, 1080, 1320];
  const front = (x: number) => 800 + ((x - 800) * ROOM.width) / (SHELL.right - SHELL.left);
  return (
    <g>
      {xs.map((x) => {
        const f = front(x);
        return (
          <g key={x}>
            <path d={`M${r1(f - 30)},0H${r1(f + 30)}L${x + 18},${SHELL.top}H${x - 18}Z`} fill={color} />
            <path d={`M${r1(f + 12)},0H${r1(f + 30)}L${x + 18},${SHELL.top}H${x + 7}Z`} fill={shade} />
            {dusty ? <path d={`M${r1(f - 30)},0L${x - 18},${SHELL.top}`} stroke={NEGLECT.cobweb} strokeWidth={2} opacity={0.4} /> : null}
          </g>
        );
      })}
      {dusty ? <Cobweb x={SHELL.left} y={SHELL.top} size={70} /> : null}
    </g>
  );
}

/* ----------------------------------------------------------------- floor */

const quad = (u0: number, v0: number, u1: number, v1: number) =>
  `M${pt(floorPoint(u0, v0))}L${pt(floorPoint(u1, v0))}L${pt(floorPoint(u1, v1))}L${pt(floorPoint(u0, v1))}Z`;

function Boards({ a, b, line, count = 18, seed = 3, missing = false }: { a: string; b: string; line: string; count?: number; seed?: number; missing?: boolean }) {
  const rand = seeded(seed);
  const boards = Array.from({ length: count }, (_, i) => i);
  return (
    <g>
      {boards.map((i) => (
        <path key={i} d={quad(i / count, 0, (i + 1) / count, 1)} fill={i % 3 === 1 ? b : a} />
      ))}
      {boards.slice(1).map((i) => {
        const top = floorPoint(i / count, 0);
        const bottom = floorPoint(i / count, 1);
        return <path key={`l${i}`} d={`M${pt(top)}L${pt(bottom)}`} stroke={line} strokeWidth={1.6} opacity={0.7} />;
      })}
      {boards.flatMap((i) => {
        const v = 0.15 + rand() * 0.7;
        const p0 = floorPoint(i / count, v);
        const p1 = floorPoint((i + 1) / count, v);
        return [<path key={`j${i}`} d={`M${pt(p0)}L${pt(p1)}`} stroke={line} strokeWidth={1.3} opacity={0.6} />];
      })}
      {missing ? <path d={quad(11 / count, 0.42, 12 / count, 0.7)} fill={NEGLECT.gap} /> : null}
    </g>
  );
}

function Grid({ a, b, line, cols, rows, chequer = false, jitter = 0 }: { a: string; b: string; line: string; cols: number; rows: number[]; chequer?: boolean; jitter?: number }) {
  const cells: ReactNode[] = [];
  for (let r = 0; r < rows.length - 1; r++) {
    const offset = jitter ? (r % 2) * 0.5 : 0;
    for (let c = -1; c < cols; c++) {
      const u0 = Math.max(0, (c + offset) / cols);
      const u1 = Math.min(1, (c + 1 + offset) / cols);
      if (u1 <= u0) continue;
      const fill = chequer ? ((r + c) % 2 === 0 ? a : b) : (r * 3 + c) % 4 === 0 ? b : a;
      cells.push(<path key={`${r}:${c}`} d={quad(u0, rows[r], u1, rows[r + 1])} fill={fill} stroke={line} strokeWidth={1.4} strokeOpacity={chequer ? 0.4 : 0.7} />);
    }
  }
  return <g>{cells}</g>;
}

const TILE_ROWS = [0, 0.1, 0.22, 0.36, 0.52, 0.7, 0.88, 1];
const FLAG_ROWS = [0, 0.16, 0.38, 0.64, 1];

function FloorFinish({ look }: { look: FloorLook }) {
  if (look.kind === "boards") return <Boards a={look.a} b={look.b} line={look.line} />;
  if (look.kind === "flags") return <Grid a={look.a} b={look.b} line={look.line} cols={7} rows={FLAG_ROWS} jitter={1} />;
  if (look.kind === "chequer") return <Grid a={look.a} b={look.b} line={look.line} cols={12} rows={TILE_ROWS} chequer />;
  return <Grid a={look.a} b={look.b} line={look.line} cols={12} rows={TILE_ROWS} />;
}

/** Leaves blown in, and dust, on a neglected floor. */
export function FloorLitter({ seed = 7, count = 9 }: { seed?: number; count?: number }) {
  const rand = seeded(seed);
  return (
    <g>
      {Array.from({ length: 5 }, (_, i) => {
        const p = floorPoint(0.1 + rand() * 0.8, 0.2 + rand() * 0.7);
        return <ellipse key={`d${i}`} cx={r1(p.x)} cy={r1(p.y)} rx={r1(60 + rand() * 80)} ry={r1(10 + rand() * 12)} fill={NEGLECT.dust} opacity={0.35} />;
      })}
      {Array.from({ length: count }, (_, i) => {
        const p = floorPoint(0.05 + rand() * 0.9, 0.1 + rand() * 0.85);
        const angle = Math.round(rand() * 180);
        return (
          <g key={i} transform={`translate(${r1(p.x)} ${r1(p.y)}) rotate(${angle})`}>
            <ellipse rx={9} ry={4} fill={i % 2 ? "#b8904e" : "#9aa060"} />
            <path d="M-8,0H8" stroke="#7d6a3c" strokeWidth={0.8} />
          </g>
        );
      })}
    </g>
  );
}

/**
 * The floor. `found`, `mended` and `look` are the three states, given by the
 * room (a living room's grey boards, a kitchen's grimy flags, a bedroom's
 * threadbare carpet).
 */
export function Floor({ step, found, mended, look }: { step: number; found: ReactNode; mended: ReactNode; look: FloorLook }) {
  return (
    <g>
      <path d={`M${SHELL.left},${SHELL.floor}H${SHELL.right}L${ROOM.width},${ROOM.height}H0Z`} fill={look.a} />
      {step === 0 ? found : step === 1 ? mended : <FloorFinish look={look} />}
      {/* the floor darkens a little towards the back wall */}
      <path d={`M${SHELL.left},${SHELL.floor}H${SHELL.right}l20,14H${SHELL.left - 20}Z`} fill="#000" opacity={0.08} />
    </g>
  );
}

export const FoundBoards = ({ missing = true }: { missing?: boolean }) => (
  <g>
    <Boards a={NEGLECT.boards} b="#958c7b" line={NEGLECT.boardsLine} missing={missing} seed={5} />
    <FloorLitter />
  </g>
);

export const MendedBoards = ({ a = "#c9ab85", b = "#c0a27b", line = "#a78a65" }: { a?: string; b?: string; line?: string }) => <Boards a={a} b={b} line={line} seed={9} />;

export const Flags = ({ a, b, line, cracks = false }: { a: string; b: string; line: string; cracks?: boolean }) => (
  <g>
    <Grid a={a} b={b} line={line} cols={7} rows={FLAG_ROWS} jitter={1} />
    {cracks ? (
      <g stroke="#5f5a50" strokeWidth={1.6} fill="none" opacity={0.7}>
        {[
          [0.3, 0.5],
          [0.62, 0.8],
          [0.78, 0.3],
        ].map(([u, v], i) => {
          const p = floorPoint(u, v);
          return <path key={i} d={`M${r1(p.x)},${r1(p.y)}l18,8l12,-6l20,10`} />;
        })}
      </g>
    ) : null}
  </g>
);

/* ------------------------------------------------------------ the window */

/**
 * The garden through a window: the sky at the world's time of day (all
 * three drawn, cross-faded by the frame's data-phase), the hills and the
 * hedge, and rain on the glass when it rains. Clipped to the opening.
 */
export function OutsideView({ id, clip, top, bottom, left, right }: { id: string; clip: ReactNode; top: number; bottom: number; left: number; right: number }) {
  const w = right - left;
  const h = bottom - top;
  const horizon = top + h * 0.62;
  return (
    <g>
      <defs>
        <clipPath id={`${id}-clip`}>{clip}</clipPath>
        <linearGradient id={`${id}-day`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9c9dc" />
          <stop offset="1" stopColor="#e4ece6" />
        </linearGradient>
        <linearGradient id={`${id}-evening`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8f8fbd" />
          <stop offset="0.6" stopColor="#e9b08f" />
          <stop offset="1" stopColor="#f3d3a8" />
        </linearGradient>
        <linearGradient id={`${id}-night`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141c3c" />
          <stop offset="1" stopColor="#2c3a68" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect x={left} y={top} width={w} height={h} fill={`url(#${id}-day)`} />
        <rect x={left} y={top} width={w} height={h} fill={`url(#${id}-evening)`} className={styles.outsideEvening} />
        <rect x={left} y={top} width={w} height={h} fill={`url(#${id}-night)`} className={styles.outsideNight} />
        <g className={styles.outsideNight}>
          <circle cx={left + w * 0.72} cy={top + h * 0.24} r={Math.min(w, h) * 0.09} fill="#f3ecd6" />
          {[0.18, 0.4, 0.58, 0.86].map((u, i) => (
            <circle key={u} cx={left + w * u} cy={top + h * (0.12 + (i % 2) * 0.16)} r={1.6} fill="#f3ecd6" />
          ))}
        </g>
        <path d={`M${left},${horizon}C${left + w * 0.3},${horizon - h * 0.12} ${left + w * 0.6},${horizon - h * 0.02} ${right},${horizon - h * 0.1}V${bottom}H${left}Z`} fill="#a9be98" />
        <path d={`M${left},${horizon + h * 0.12}C${left + w * 0.4},${horizon + h * 0.02} ${left + w * 0.7},${horizon + h * 0.14} ${right},${horizon + h * 0.06}V${bottom}H${left}Z`} fill="#7f9a6c" />
        <circle cx={left + w * 0.2} cy={horizon - h * 0.02} r={h * 0.09} fill="#5f7f55" />
        <circle cx={left + w * 0.27} cy={horizon - h * 0.05} r={h * 0.07} fill="#678a5a" />
        {[0.12, 0.34, 0.5, 0.66, 0.82].map((u, i) => (
          <circle key={u} cx={left + w * u} cy={bottom - h * 0.08 - (i % 2) * 6} r={4} fill={i % 2 ? "#e48aa0" : "#f2e3b4"} />
        ))}
        <g className={styles.rainOnGlass}>
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M${r1(left + ((i * 37) % w))},${r1(top + ((i * 53) % h))}l-6,22`} stroke="#e9eef3" strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
          ))}
        </g>
      </g>
    </g>
  );
}

/* --------------------------------------------------------------- details */

export function Cobweb({ x, y, size, flip = false }: { x: number; y: number; size: number; flip?: boolean }) {
  const s = flip ? -1 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${s} 1)`} stroke={NEGLECT.cobweb} strokeWidth={1.1} fill="none" opacity={0.75}>
      <path d={`M0,0L${size},${size * 0.2}M0,0L${size * 0.7},${size * 0.7}M0,0L${size * 0.2},${size}`} />
      {[0.35, 0.6, 0.85].map((t) => (
        <path key={t} d={`M${size * t},${size * 0.2 * t}Q${size * 0.55 * t},${size * 0.4 * t} ${size * 0.7 * t},${size * 0.7 * t}Q${size * 0.4 * t},${size * 0.6 * t} ${size * 0.2 * t},${size * t}`} />
      ))}
    </g>
  );
}

/** A soft shadow on the floor under something standing on it. */
export const FloorShadow = ({ cx, cy, rx, ry = 12 }: { cx: number; cy: number; rx: number; ry?: number }) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#2c2418" opacity={0.2} />
);

/** Ivy creeping in at a neglected window. */
export function Ivy({ x, y, seed = 4, length = 6, dir = 1 }: { x: number; y: number; seed?: number; length?: number; dir?: 1 | -1 }) {
  const rand = seeded(seed);
  return (
    <g>
      <path d={`M${x},${y}c${dir * 20},30 ${dir * -10},60 ${dir * 10},${length * 18}`} stroke={NEGLECT.ivyDark} strokeWidth={2} fill="none" />
      {Array.from({ length }, (_, i) => (
        <path
          key={i}
          d="M0,0c-6,-6 -10,2 -6,6c-4,4 2,8 6,4c4,4 10,-2 6,-6c4,-4 -2,-10 -6,-4z"
          transform={`translate(${r1(x + dir * (6 + rand() * 18 - 9))} ${r1(y + i * 18 + 6)}) rotate(${Math.round(rand() * 60 - 30)}) scale(1.4)`}
          fill={i % 2 ? NEGLECT.ivy : NEGLECT.ivyDark}
        />
      ))}
    </g>
  );
}
