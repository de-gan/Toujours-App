/**
 * The furnishings, drawn: one small parametric drawing per piece, in its
 * parts' colours (materials.ts), lit from the upper left like the rest of
 * the house. Floor and surface pieces are drawn about their standing point
 * (0, 0: the middle of the line they stand on, y up is negative) at the
 * back wall's scale; wall pieces fill their cells; rugs lie on the floor's
 * own cells; curtains hang at the room's window.
 *
 * Where each piece goes is scene/house.ts (layoutRoom); nothing here decides it.
 */
import type { ReactNode } from "react";
import type { FurnishingInfo, RoomGrid } from "../../catalog";
import type { ActionOption, FurnishingId, RoomId, SpeciesId } from "../../constants";
import type { WorldPlacement } from "../../model";
import { CutFlower } from "../plants";
import styles from "./house.module.css";
import { CELL_WIDTH, floorPoint, FURNISHING_HEIGHT, WINDOW_FRAMES, wallRect, type PieceLayout } from "../../scene/house";
import { pieceColours, type Swatch } from "./materials";
import { Glow } from "./parts";
import { FloorShadow } from "./shell";

/**
 * Where a piece's own life stands, as the page worked it out from its state
 * (house/life.ts): lit, its flowers, a pot of tea, the places set at a
 * table, music playing (on this screen only), the board's latest note.
 */
export type PieceLife = {
  on: boolean;
  flowers: readonly SpeciesId[];
  tea: boolean;
  places: readonly ActionOption[];
  playing: boolean;
  note: string | null;
};
export const NO_LIFE: PieceLife = { on: false, flowers: [], tea: false, places: [], playing: false, note: null };

type Draw = { W: number; H: number; a: Swatch; b: Swatch; lit: boolean; life: PieceLife };
const LIGHT = "#ffd98f";
const PAPER = "#f4f1ea";

/* ------------------------------------------------------------ floor */

function Settee({ W, H, a, b, arms = 22, back = 0.62 }: Draw & { arms?: number; back?: number }) {
  const w = W / 2;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 6} ry={7} />
      {[-w + 14, w - 14].map((x) => (
        <rect key={x} x={x - 4} y={-16} width={8} height={16} fill={b.shade} />
      ))}
      <rect x={-w + arms - 6} y={-H} width={W - (arms - 6) * 2} height={H * back} rx={16} fill={a.shade} />
      <rect x={-w + arms - 2} y={-H + 6} width={W - (arms - 2) * 2} height={H * back - 12} rx={14} fill={a.main} />
      <rect x={-w + 4} y={-H * 0.52} width={W - 8} height={H * 0.38} rx={10} fill={a.main} />
      <path d={`M${-w + arms},${-H * 0.52 + 6}H${w - arms}`} stroke={a.light} strokeWidth={3} opacity={0.6} />
      <path d={`M0,${-H * 0.5}V${-H * 0.16}`} stroke={a.shade} strokeWidth={2} />
      {[-w, w - arms].map((x, i) => (
        <rect key={x} x={x} y={-H * 0.66} width={arms} height={H * 0.52} rx={10} fill={i ? a.shade : a.main} />
      ))}
    </g>
  );
}

function Camelback(p: Draw) {
  const { W, H, a, b } = p;
  const w = W / 2;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 6} ry={7} />
      {[-w + 12, -w / 3, w / 3, w - 12].map((x) => (
        <path key={x} d={`M${x - 4},0l2,-16h4l2,16Z`} fill={b.main} />
      ))}
      <path d={`M${-w + 16},${-H * 0.5}C${-w + 20},${-H * 0.9} ${-w / 3},${-H * 0.78} 0,${-H}C${w / 3},${-H * 0.78} ${w - 20},${-H * 0.9} ${w - 16},${-H * 0.5}Z`} fill={a.shade} />
      <path d={`M${-w + 26},${-H * 0.5}C${-w + 30},${-H * 0.84} ${-w / 3},${-H * 0.72} 0,${-H * 0.92}C${w / 3},${-H * 0.72} ${w - 30},${-H * 0.84} ${w - 26},${-H * 0.5}Z`} fill={a.main} />
      <rect x={-w + 6} y={-H * 0.52} width={W - 12} height={H * 0.38} rx={10} fill={a.main} />
      {[-W / 6, W / 6].map((x) => (
        <path key={x} d={`M${x},${-H * 0.5}V${-H * 0.16}`} stroke={a.shade} strokeWidth={2} />
      ))}
      <path d={`M${-w + 16},${-H * 0.14}H${w - 16}`} stroke={b.main} strokeWidth={6} />
      {[-w, w - 24].map((x, i) => (
        <path key={x} d={`M${x + 4},${-H * 0.14}V${-H * 0.56}q10,-12 20,0V${-H * 0.14}Z`} fill={i ? a.shade : a.main} />
      ))}
    </g>
  );
}

function Chesterfield({ W, H, a, b }: Draw) {
  const w = W / 2;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 6} ry={7} />
      {[-w + 14, w - 14].map((x) => (
        <circle key={x} cx={x} cy={-6} r={6} fill={b.main} />
      ))}
      <rect x={-w + 10} y={-H} width={W - 20} height={H * 0.6} rx={8} fill={a.shade} />
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} cx={-w + 34 + i * ((W - 68) / 8)} cy={-H + 18 + (i % 2) * 18} r={2.4} fill={a.light} opacity={0.7} />
      ))}
      <rect x={-w + 4} y={-H * 0.5} width={W - 8} height={H * 0.4} rx={8} fill={a.main} />
      {[-W / 6, W / 6].map((x) => (
        <path key={x} d={`M${x},${-H * 0.48}V${-H * 0.14}`} stroke={a.shade} strokeWidth={2} />
      ))}
      {[-w - 4, w - 26].map((x, i) => (
        <g key={x}>
          <rect x={x} y={-H * 0.86} width={30} height={H * 0.76} rx={8} fill={i ? a.shade : a.main} />
          <circle cx={x + 15} cy={-H * 0.86 + 6} r={14} fill={i ? a.shade : a.main} />
        </g>
      ))}
    </g>
  );
}

function Wingback({ W, H, a, b }: Draw) {
  const w = Math.min(W / 2, 74);
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 10} ry={8} />
      {[-w + 10, w - 10].map((x) => (
        <path key={x} d={`M${x - 4},0l2,-18h4l2,18Z`} fill={b.main} />
      ))}
      <path d={`M${-w + 14},${-H * 0.4}V${-H + 14}Q0,${-H - 14} ${w - 14},${-H + 14}V${-H * 0.4}Z`} fill={a.shade} />
      <path d={`M${-w + 24},${-H * 0.42}V${-H + 22}Q0,${-H - 2} ${w - 24},${-H + 22}V${-H * 0.42}Z`} fill={a.main} />
      <rect x={-w + 6} y={-H * 0.44} width={w * 2 - 12} height={H * 0.3} rx={8} fill={a.main} />
      <path d={`M${-w},${-H * 0.16}V${-H * 0.72}q0,-24 22,-26V${-H * 0.16}Z`} fill={a.main} />
      <path d={`M${w},${-H * 0.16}V${-H * 0.72}q0,-24 -22,-26V${-H * 0.16}Z`} fill={a.shade} />
      <path d={`M${-w + 8},${-H * 0.16}H${w - 8}`} stroke={b.shade} strokeWidth={5} />
      <path d={`M${-w + 30},${-H * 0.4}H${w - 30}`} stroke={a.light} strokeWidth={3} opacity={0.5} />
    </g>
  );
}

function CaneChair({ W, H, a, b }: Draw) {
  const w = Math.min(W / 2, 70);
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 8} ry={7} />
      <path d={`M${-w + 8},0L${-w + 16},${-H * 0.5}M${w - 8},0L${w - 16},${-H * 0.5}`} stroke={a.shade} strokeWidth={6} />
      <path d={`M${-w + 10},${-H * 0.44}Q${-w},${-H} 0,${-H}Q${w},${-H} ${w - 10},${-H * 0.44}Z`} fill={a.main} />
      <g stroke={a.shade} strokeWidth={1.4} opacity={0.6}>
        {Array.from({ length: 7 }, (_, i) => (
          <path key={i} d={`M${-w + 18 + i * ((w * 2 - 36) / 6)},${-H * 0.46}V${-H * 0.9}`} />
        ))}
        <path d={`M${-w + 14},${-H * 0.62}H${w - 14}M${-w + 16},${-H * 0.78}H${w - 16}`} />
      </g>
      <rect x={-w + 4} y={-H * 0.5} width={w * 2 - 8} height={H * 0.18} rx={9} fill={b.main} />
      <path d={`M${-w + 12},${-H * 0.34}H${w - 12}`} stroke={b.shade} strokeWidth={3} />
    </g>
  );
}

function CoffeeTable({ W, H, a }: Draw) {
  const w = W / 2 - 10;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 4} ry={6} />
      <path d={`M${-w + 10},0V${-H + 10}M${w - 10},0V${-H + 10}`} stroke={a.shade} strokeWidth={8} />
      <path d={`M${-w + 10},${-H * 0.3}H${w - 10}`} stroke={a.shade} strokeWidth={5} />
      <path d={`M${-w + 6},${-H}H${w - 6}L${w},${-H + 12}H${-w}Z`} fill={a.light} />
      <rect x={-w} y={-H + 12} width={w * 2} height={10} fill={a.main} />
    </g>
  );
}

function SideTable({ H, a }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={30} ry={5} />
      <path d="M-18,0L-8,-60M18,0L8,-60M0,0V-60" stroke={a.shade} strokeWidth={5} />
      <rect x={-6} y={-H + 8} width={12} height={H - 60} fill={a.main} />
      <ellipse cx={0} cy={-H + 4} rx={36} ry={8} fill={a.light} />
      <path d={`M-36,${-H + 4}a36,8 0 0 0 72,0v6a36,8 0 0 1 -72,0Z`} fill={a.main} />
    </g>
  );
}

function Bookshelf({ W, H, a }: Draw) {
  const w = W / 2 - 6;
  const shelves = 4;
  const gap = (H - 30) / shelves;
  const books = ["#8b5a4a", "#526d58", "#d8bb76", "#6566a5", "#b78d67", "#a9be98", "#c9603f", "#e6d8b8"];
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 6} ry={7} />
      <rect x={-w} y={-H} width={w * 2} height={H} fill={a.main} />
      <rect x={w - 10} y={-H} width={10} height={H} fill={a.shade} />
      <rect x={-w + 10} y={-H + 12} width={w * 2 - 20} height={H - 24} fill={a.shade} opacity={0.7} />
      {Array.from({ length: shelves }, (_, s) => {
        const y = -H + 12 + (s + 1) * gap;
        let x = -w + 14;
        const row: ReactNode[] = [];
        for (let i = 0; x < w - 20 - (s === 1 ? 50 : 0); i += 1) {
          const bw = 8 + ((i * 7 + s * 3) % 3) * 4;
          const bh = gap - 14 - ((i * 5 + s) % 3) * 6;
          row.push(<rect key={i} x={x} y={y - bh} width={bw} height={bh} fill={books[(i + s * 3) % books.length]} />);
          x += bw + 1.5;
        }
        return (
          <g key={s}>
            {row}
            {s === 1 ? <path d={`M${w - 52},${y}c0,-22 30,-22 30,0Z`} fill="#c38c8d" /> : null}
            <rect x={-w + 6} y={y} width={w * 2 - 12} height={6} fill={a.light} />
          </g>
        );
      })}
      <rect x={-w - 4} y={-H - 6} width={w * 2 + 8} height={10} fill={a.light} />
    </g>
  );
}

function RecordCabinet({ W, H, a, b, life }: Draw) {
  const w = W / 2 - 8;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 4} ry={6} />
      {[-w + 12, w - 12].map((x) => (
        <path key={x} d={`M${x - 3},0l-3,-16h12l-3,16Z`} fill={b.main} />
      ))}
      <rect x={-w} y={-H} width={w * 2} height={H - 16} rx={4} fill={a.main} />
      <rect x={-w} y={-H} width={w * 2} height={8} fill={a.light} />
      <rect x={-w + 10} y={-H + 16} width={w - 14} height={H - 42} fill={a.shade} opacity={0.6} />
      <rect x={4} y={-H + 16} width={w - 14} height={H - 42} fill={a.shade} opacity={0.6} />
      <g stroke={a.light} strokeWidth={1.5} opacity={0.5}>
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d={`M${-w + 16 + i * 10},${-H + 22}V${-30}`} />
        ))}
      </g>
      <circle cx={-8} cy={-H / 2} r={4} fill={b.main} />
      <circle cx={8} cy={-H / 2} r={4} fill={b.main} />
      {/* the turntable */}
      <rect x={-w + 18} y={-H - 10} width={70} height={10} rx={2} fill={a.shade} />
      <g transform={`translate(${-w + 46} ${-H - 12})`}>
        <ellipse rx={24} ry={5} fill="#2b2522" />
        <g className={life.playing ? styles.spin : undefined}>
          <ellipse rx={16} ry={3.4} fill="#3b332f" />
          <ellipse rx={6} ry={1.4} fill={life.playing ? "#c9603f" : "#8a6a4a"} />
        </g>
      </g>
      <path d={`M${-w + 82},${-H - 14}l${life.playing ? -22 : -6},${life.playing ? 2 : -6}`} stroke={b.main} strokeWidth={2.4} strokeLinecap="round" />
      {life.playing ? <MusicNotes x={-w + 46} y={-H - 24} /> : null}
    </g>
  );
}

/** Notes drifting up from something playing (CSS; still under reduced motion). */
function MusicNotes({ x, y }: { x: number; y: number }) {
  return (
    <g className={styles.notes} transform={`translate(${x} ${y})`}>
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M${i * 10 - 10},0v-12l8,-3v12M${i * 10 - 10},0a3,2.4 0 1 1 -1,-1`} stroke="#5b4a3e" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      ))}
    </g>
  );
}

function FloorLamp({ H, a, b, lit }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={28} ry={5} />
      <ellipse cx={0} cy={-3} rx={22} ry={5} fill={a.shade} />
      <rect x={-2.5} y={-H + 50} width={5} height={H - 52} fill={a.main} />
      <path d={`M-34,${-H + 52}L-22,${-H}H22L34,${-H + 52}Z`} fill={lit ? LIGHT : b.main} />
      <g stroke={lit ? "#f0c069" : b.shade} strokeWidth={1.5} opacity={0.7}>
        {[-24, -12, 0, 12, 24].map((x) => (
          <path key={x} d={`M${x * 0.7},${-H}L${x},${-H + 52}`} />
        ))}
      </g>
    </g>
  );
}

function FarmhouseTable({ W, H, a, b, life }: Draw) {
  const w = W / 2 - 8;
  return (
    <g>
      <FloorShadow cx={0} cy={3} rx={w + 6} ry={9} />
      {[-w + 14, w - 14].map((x) => (
        <rect key={x} x={x - 6} y={-H + 14} width={12} height={H - 14} fill={a.shade} />
      ))}
      <path d={`M${-w + 14},${-H * 0.28}H${w - 14}`} stroke={a.shade} strokeWidth={6} />
      <path d={`M${-w + 14},${-H}H${w - 14}L${w},${-H + 14}H${-w}Z`} fill={a.light} />
      <rect x={-w} y={-H + 14} width={w * 2} height={12} fill={a.main} />
      {/* a runner down the middle */}
      <path d={`M${-w * 0.55},${-H + 1}H${w * 0.55}L${w * 0.6},${-H + 14}H${-w * 0.6}Z`} fill={b.main} opacity={0.9} />
      <rect x={-w * 0.6} y={-H + 14} width={w * 1.2} height={6} fill={b.shade} opacity={0.9} />
      <Places places={life.places} y={-H + 8} xs={[-w * 0.72, w * 0.72]} />
    </g>
  );
}

/** A place set at a table, for tea, breakfast or supper: one at each end. */
function Places({ places, y, xs }: { places: readonly ActionOption[]; y: number; xs: [number, number] }) {
  return (
    <g>
      {places.slice(0, 2).map((option, i) => {
        const x = xs[i];
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <ellipse cx={0} cy={0} rx={15} ry={3.6} fill="#f4f1ea" stroke="#d6cfc2" strokeWidth={1} />
            {option === "tea" ? (
              <g>
                <path d="M-6,-1h10l-1,-8h-8Z" fill="#f4f1ea" stroke="#d6cfc2" strokeWidth={1} />
                <path d="M4,-7c4,0 4,4 0,4" stroke="#d6cfc2" strokeWidth={1.4} fill="none" />
              </g>
            ) : option === "breakfast" ? (
              <g>
                <rect x={-8} y={-5} width={9} height={5} rx={1.5} fill="#d8a85e" />
                <circle cx={5} cy={-3} r={3.4} fill="#f6f0dc" />
                <circle cx={5} cy={-3} r={1.6} fill="#ecc24c" />
              </g>
            ) : (
              <g>
                <ellipse cx={0} cy={-2} rx={9} ry={2.6} fill="#c9603f" opacity={0.85} />
                <path d="M11,-1v-12M9,-13h4" stroke="#cfd8dd" strokeWidth={1.4} />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

function BistroTable({ H, a, life }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={36} ry={6} />
      <path d="M-26,0L0,-20L26,0" stroke={a.shade} strokeWidth={6} fill="none" />
      <rect x={-4} y={-H + 6} width={8} height={H - 24} fill={a.shade} />
      <ellipse cx={0} cy={-H} rx={56} ry={10} fill={a.light} />
      <path d={`M-56,${-H}a56,10 0 0 0 112,0v6a56,10 0 0 1 -112,0Z`} fill={a.main} />
      <Places places={life.places} y={-H + 2} xs={[-34, 34]} />
    </g>
  );
}

function LadderChair({ H, a, b }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={30} ry={5} />
      <path d={`M-22,0V${-H}M18,0V${-H}`} stroke={a.main} strokeWidth={6} />
      <path d={`M-14,0V${-H * 0.44}M24,0V${-H * 0.44}`} stroke={a.shade} strokeWidth={5} />
      {[0.66, 0.8, 0.94].map((f) => (
        <path key={f} d={`M-22,${-H * f}H18`} stroke={a.main} strokeWidth={6} />
      ))}
      <path d={`M-24,${-H * 0.46}H26L30,${-H * 0.4}H-28Z`} fill={b.main} />
      <path d={`M-20,${-H * 0.43}H24`} stroke={b.shade} strokeWidth={2} />
    </g>
  );
}

function SpindleChair({ H, a }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={30} ry={5} />
      <path d={`M-22,0L-18,${-H * 0.44}M22,0L18,${-H * 0.44}`} stroke={a.shade} strokeWidth={5} />
      <path d={`M-20,${-H * 0.44}Q-24,${-H} 0,${-H}Q24,${-H} 20,${-H * 0.44}`} stroke={a.main} strokeWidth={6} fill="none" />
      {[-10, 0, 10].map((x) => (
        <path key={x} d={`M${x},${-H * 0.46}V${-H * 0.9}`} stroke={a.main} strokeWidth={3} />
      ))}
      <path d={`M-28,${-H * 0.46}H28L24,${-H * 0.4}H-24Z`} fill={a.main} />
    </g>
  );
}

function PaintedDresser({ W, H, a, b }: Draw) {
  const w = W / 2 - 6;
  const base = H * 0.46;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 4} ry={7} />
      {/* the cupboards below */}
      <rect x={-w} y={-base} width={w * 2} height={base} fill={a.main} />
      <rect x={-w - 4} y={-base - 8} width={w * 2 + 8} height={10} fill={a.light} />
      <rect x={-w + 8} y={-base + 14} width={w - 12} height={base - 26} rx={3} fill={a.shade} opacity={0.6} />
      <rect x={4} y={-base + 14} width={w - 12} height={base - 26} rx={3} fill={a.shade} opacity={0.6} />
      {[-8, 8].map((x) => (
        <circle key={x} cx={x} cy={-base / 2} r={3.5} fill="#c49a4a" />
      ))}
      {/* the plate shelves above */}
      <rect x={-w + 8} y={-H} width={w * 2 - 16} height={H - base - 8} fill={a.shade} />
      <rect x={-w + 2} y={-H - 6} width={w * 2 - 4} height={10} fill={a.main} />
      {[0.4, 0.7].map((f) => {
        const y = -H + (H - base) * f;
        return (
          <g key={f}>
            {[-w + 28, -w + 58, w - 58, w - 28].map((x) => (
              <g key={x}>
                <circle cx={x} cy={y - 16} r={13} fill={b.main} stroke={b.shade} strokeWidth={1.5} />
                <circle cx={x} cy={y - 16} r={7} fill="none" stroke={b.shade} strokeWidth={1.2} />
              </g>
            ))}
            <rect x={-w + 8} y={y} width={w * 2 - 16} height={5} fill={a.main} />
          </g>
        );
      })}
      <rect x={-w + 8} y={-H} width={8} height={H - base - 8} fill={a.main} />
      <rect x={w - 16} y={-H} width={8} height={H - base - 8} fill={a.main} />
    </g>
  );
}

function KitchenCabinet({ W, H, a, b }: Draw) {
  const w = W / 2 - 6;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 4} ry={6} />
      <rect x={-w} y={-H + 12} width={w * 2} height={H - 12} fill={a.main} />
      <rect x={-w - 6} y={-H} width={w * 2 + 12} height={14} fill={b.main} />
      <rect x={-w - 6} y={-H + 10} width={w * 2 + 12} height={4} fill={b.shade} />
      <rect x={-w + 8} y={-H + 24} width={w - 12} height={H - 40} rx={3} fill={a.shade} opacity={0.55} />
      <rect x={4} y={-H + 24} width={w - 12} height={H - 40} rx={3} fill={a.shade} opacity={0.55} />
      {[-10, 10].map((x) => (
        <circle key={x} cx={x} cy={-H / 2} r={3.5} fill="#c49a4a" />
      ))}
    </g>
  );
}

function HerbTrolley({ H, a, b }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={34} ry={5} />
      {[-24, 24].map((x) => (
        <circle key={x} cx={x} cy={-5} r={5} fill={a.shade} />
      ))}
      <path d={`M-30,-10V${-H + 20}M30,-10V${-H + 20}`} stroke={a.main} strokeWidth={4} />
      {[-12, -H * 0.5, -H + 22].map((y) => (
        <path key={y} d={`M-34,${y}H34`} stroke={a.main} strokeWidth={4} />
      ))}
      {[-18, 4, 22].map((x, i) => (
        <g key={x}>
          <path d={`M${x - 9},${-H + 22}l2,-16h14l2,16Z`} fill={b.main} />
          <path d={`M${x},${-H + 6}c-8,-12 -4,-22 0,-26c4,4 8,14 0,26Z`} fill={i === 1 ? "#7f9a6c" : "#5f8a55"} />
          <path d={`M${x - 9},${-H * 0.5}l2,-16h14l2,16Z`} fill={b.shade} />
          <path d={`M${x},${-H * 0.5 - 16}c-6,-10 -2,-18 0,-20c3,4 6,10 0,20Z`} fill="#7f9a6c" />
        </g>
      ))}
    </g>
  );
}

function BrassBed({ W, H, a, b }: Draw) {
  const w = W / 2 - 14;
  return (
    <g>
      <FloorShadow cx={0} cy={4} rx={w + 10} ry={12} />
      {/* the head, at the back */}
      <path d={`M${-w + 10},${-H * 0.5}V${-H}M${w - 10},${-H * 0.5}V${-H}`} stroke={a.main} strokeWidth={7} />
      <path d={`M${-w + 10},${-H + 18}H${w - 10}M${-w + 10},${-H + 40}H${w - 10}`} stroke={a.main} strokeWidth={5} />
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={`M${-w + 40 + i * ((w * 2 - 80) / 6)},${-H + 40}V${-H * 0.56}`} stroke={a.shade} strokeWidth={3.5} />
      ))}
      {[-w + 10, w - 10].map((x) => (
        <circle key={x} cx={x} cy={-H - 4} r={8} fill={a.light} />
      ))}
      {/* pillows, the mattress and the quilt coming towards you */}
      <rect x={-w + 26} y={-H * 0.62} width={w - 34} height={34} rx={14} fill={PAPER} />
      <rect x={8} y={-H * 0.62} width={w - 34} height={34} rx={14} fill={PAPER} />
      <path d={`M${-w + 6},${-H * 0.5}H${w - 6}L${w + 8},-26H${-w - 8}Z`} fill={b.main} />
      <path d={`M${-w + 6},${-H * 0.5}H${w - 6}L${w - 2},${-H * 0.44}H${-w + 2}Z`} fill={b.light} />
      <g stroke={b.shade} strokeWidth={2} opacity={0.7}>
        {[-0.5, 0, 0.5].map((f) => (
          <path key={f} d={`M${f * w * 0.95},${-H * 0.5}L${f * w * 1.06},-26`} />
        ))}
        <path d={`M${-w},${-H * 0.28}H${w}`} />
      </g>
      <rect x={-w - 8} y={-26} width={w * 2 + 16} height={14} fill={b.shade} />
      {/* the foot */}
      <path d={`M${-w - 4},0V-50M${w + 4},0V-50`} stroke={a.main} strokeWidth={6} />
      <path d={`M${-w - 4},-44H${w + 4}`} stroke={a.light} strokeWidth={4} />
    </g>
  );
}

function CarvedBed({ W, H, a, b }: Draw) {
  const w = W / 2 - 14;
  return (
    <g>
      <FloorShadow cx={0} cy={4} rx={w + 10} ry={12} />
      <path d={`M${-w + 4},${-H * 0.46}V${-H + 20}Q0,${-H - 24} ${w - 4},${-H + 20}V${-H * 0.46}Z`} fill={a.main} />
      <path d={`M${-w + 20},${-H * 0.56}V${-H + 30}Q0,${-H - 6} ${w - 20},${-H + 30}V${-H * 0.56}Z`} fill={a.shade} />
      {[-0.5, 0, 0.5].map((f) => (
        <path key={f} d={`M${f * w - 14},${-H + 30}c8,-14 20,-14 28,0c-8,8 -20,8 -28,0Z`} fill={a.light} opacity={0.7} />
      ))}
      <rect x={-w + 26} y={-H * 0.62} width={w - 34} height={34} rx={14} fill={PAPER} />
      <rect x={8} y={-H * 0.62} width={w - 34} height={34} rx={14} fill={PAPER} />
      <path d={`M${-w + 6},${-H * 0.5}H${w - 6}L${w + 8},-26H${-w - 8}Z`} fill={b.main} />
      <path d={`M${-w + 6},${-H * 0.5}H${w - 6}L${w - 2},${-H * 0.44}H${-w + 2}Z`} fill={b.light} />
      <path d={`M${-w},${-H * 0.26}H${w}`} stroke={b.shade} strokeWidth={2} />
      <rect x={-w - 8} y={-30} width={w * 2 + 16} height={30} rx={4} fill={a.main} />
      <rect x={-w - 8} y={-30} width={w * 2 + 16} height={6} fill={a.light} />
    </g>
  );
}

function BedsideTable({ H, a }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={34} ry={5} />
      <path d="M-26,0V-20M26,0V-20" stroke={a.shade} strokeWidth={5} />
      <rect x={-30} y={-H} width={60} height={H - 16} fill={a.main} />
      <rect x={-34} y={-H - 4} width={68} height={8} fill={a.light} />
      <rect x={-24} y={-H + 12} width={48} height={20} rx={2} fill={a.shade} opacity={0.6} />
      <circle cx={0} cy={-H + 22} r={3} fill="#c49a4a" />
    </g>
  );
}

function ChestOfDrawers({ W, H, a, b }: Draw) {
  const w = W / 2 - 14;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 4} ry={6} />
      <rect x={-w} y={-H} width={w * 2} height={H - 8} fill={a.main} />
      <rect x={-w - 4} y={-H - 6} width={w * 2 + 8} height={10} fill={a.light} />
      {[0, 1, 2].map((i) => {
        const y = -H + 10 + i * ((H - 26) / 3);
        return (
          <g key={i}>
            <rect x={-w + 8} y={y} width={w * 2 - 16} height={(H - 26) / 3 - 6} rx={2} fill={a.shade} opacity={0.55} />
            {[-w / 2, w / 2].map((x) => (
              <path key={x} d={`M${x - 8},${y + 14}h16`} stroke={b.main} strokeWidth={4} strokeLinecap="round" />
            ))}
          </g>
        );
      })}
    </g>
  );
}

function PaintedWardrobe({ W, H, a, b }: Draw) {
  const w = W / 2 - 8;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 6} ry={8} />
      <path d={`M${-w},0V${-H + 20}Q0,${-H - 16} ${w},${-H + 20}V0Z`} fill={a.main} />
      <path d={`M${w - 12},0V${-H + 18}l12,2V0Z`} fill={a.shade} />
      <rect x={-w + 12} y={-H + 34} width={w - 18} height={H - 70} rx={4} fill={a.shade} opacity={0.5} />
      <rect x={6} y={-H + 34} width={w - 18} height={H - 70} rx={4} fill={a.shade} opacity={0.5} />
      {/* a band of painted flowers */}
      {[-w + 30, -w / 3, w / 3, w - 30].map((x, i) => (
        <g key={x}>
          <circle cx={x} cy={-H + 60} r={7} fill={i % 2 ? "#d9a3a4" : "#f2e3b4"} />
          <path d={`M${x - 10},${-H + 66}q10,-10 20,0`} stroke="#7f9a6c" strokeWidth={2} fill="none" />
        </g>
      ))}
      {[-6, 6].map((x) => (
        <circle key={x} cx={x} cy={-H / 2} r={4} fill={b.main} />
      ))}
      <rect x={-w} y={-24} width={w * 2} height={24} fill={a.shade} opacity={0.55} />
    </g>
  );
}

function BlanketChest({ W, H, a, b }: Draw) {
  const w = W / 2 - 12;
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={w + 4} ry={6} />
      <rect x={-w} y={-H + 8} width={w * 2} height={H - 8} fill={a.main} />
      <rect x={-w - 4} y={-H} width={w * 2 + 8} height={12} rx={3} fill={a.light} />
      <path d={`M${-w + 6},${-H + 12}V0M${w - 6},${-H + 12}V0`} stroke={a.shade} strokeWidth={5} />
      {/* a folded blanket on top */}
      <path d={`M${-w * 0.6},${-H}V${-H - 16}H${w * 0.6}V${-H}Z`} fill={b.main} />
      <path d={`M${-w * 0.6},${-H - 8}H${w * 0.6}`} stroke={b.shade} strokeWidth={2} />
    </g>
  );
}

function Fern({ H, a }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={30} ry={5} />
      {[-1, -0.5, 0, 0.5, 1].map((d) => (
        <path key={d} d={`M0,-44Q${d * 40},${-H * 0.8} ${d * 66},${-H * 0.5 - Math.abs(d) * -20}`} stroke={d ? "#5f8a55" : "#47664a"} strokeWidth={9} fill="none" strokeLinecap="round" />
      ))}
      <path d="M-24,0L-28,-46H28L24,0Z" fill={a.main} />
      <rect x={-30} y={-50} width={60} height={8} rx={2} fill={a.light} />
    </g>
  );
}

function Olive({ H, a }: Draw) {
  return (
    <g>
      <FloorShadow cx={0} cy={2} rx={30} ry={5} />
      <path d={`M0,-44C-6,${-H * 0.4} 8,${-H * 0.6} 0,${-H * 0.7}`} stroke="#7a5a3c" strokeWidth={6} fill="none" />
      {[
        [-30, 0.72, 34],
        [26, 0.76, 32],
        [-4, 0.9, 36],
        [8, 0.62, 26],
      ].map(([x, f, r], i) => (
        <ellipse key={i} cx={Number(x)} cy={-H * Number(f)} rx={Number(r)} ry={Number(r) * 0.7} fill={i % 2 ? "#8ea07a" : "#7f9070"} />
      ))}
      <path d="M-26,0L-30,-46H30L26,0Z" fill={a.main} />
      <rect x={-32} y={-50} width={64} height={8} rx={2} fill={a.light} />
    </g>
  );
}

/* ------------------------------------------------------------ surface */

/**
 * Stems in a vessel, fanned from its mouth: the tallest in the middle, the
 * rest leaning out; a branch stands tallest. Fixed angles, so both of you
 * see the same arrangement.
 */
export function Arrangement({ flowers, y, reach, spread }: { flowers: readonly SpeciesId[]; y: number; reach: number; spread: number }) {
  if (!flowers.length) return null;
  const n = flowers.length;
  const order = [...flowers.keys()].sort((i, j) => Math.abs(i - (n - 1) / 2) - Math.abs(j - (n - 1) / 2));
  return (
    <g transform={`translate(0 ${y})`}>
      {flowers.map((species, i) => {
        const t = n === 1 ? 0 : i / (n - 1) - 0.5;
        const angle = t * spread * 2;
        const length = reach * (1 - Math.abs(t) * 0.35) * (species === "cherry-tree" ? 1.5 : 1) * (0.94 + ((i * 37) % 7) / 60);
        return { i, el: <CutFlower key={i} species={species} length={length} angle={angle} /> };
      })
        .sort((x, y2) => order.indexOf(y2.i) - order.indexOf(x.i))
        .map((x) => x.el)}
    </g>
  );
}

function Vase({ a, life }: Draw) {
  return (
    <g>
      <Arrangement flowers={life.flowers} y={-30} reach={30} spread={34} />
      <path d="M-12,0C-20,-14 -16,-30 -6,-32H6C16,-30 20,-14 12,0Z" fill={a.main} />
      <path d="M-10,-6C-14,-16 -12,-26 -6,-28" stroke={a.light} strokeWidth={3} fill="none" />
    </g>
  );
}

function BudVase({ a, life }: Draw) {
  return (
    <g>
      <Arrangement flowers={life.flowers} y={-24} reach={20} spread={12} />
      <path d="M-6,0C-10,-8 -6,-14 -3,-18V-24H3V-18C6,-14 10,-8 6,0Z" fill={a.main} />
    </g>
  );
}

function StonewareJug({ a, life }: Draw) {
  return (
    <g>
      <Arrangement flowers={life.flowers} y={-34} reach={34} spread={38} />
      <path d="M-14,0C-20,-12 -18,-26 -12,-34H12C18,-26 20,-12 14,0Z" fill={a.main} />
      <path d="M12,-28c12,-2 14,16 2,20" stroke={a.shade} strokeWidth={4} fill="none" />
      <path d="M-12,-34H12" stroke={a.shade} strokeWidth={3} />
      <path d="M-11,-6C-15,-14 -14,-22 -10,-28" stroke={a.light} strokeWidth={3} fill="none" opacity={0.7} />
    </g>
  );
}

function CrystalVase({ life }: Draw) {
  return (
    <g>
      <Arrangement flowers={life.flowers} y={-48} reach={38} spread={40} />
      <path d="M-10,0L-14,-48H14L10,0Z" fill="#dfeaf0" opacity={0.75} stroke="#b9cbd6" strokeWidth={1.5} />
      {[-8, -2, 4, 10].map((x) => (
        <path key={x} d={`M${x - 1},-44L${x * 0.7},-4`} stroke="#ffffff" strokeWidth={1.4} opacity={0.8} />
      ))}
      <path d="M-12,-30H12" stroke="#a9c4d0" strokeWidth={1} opacity={0.6} />
      <ellipse cx={0} cy={-48} rx={14} ry={2.6} fill="#eef5f8" stroke="#b9cbd6" strokeWidth={1} />
    </g>
  );
}

function FloatingBowl({ a, life }: Draw) {
  const xs = [-12, 12, 0];
  return (
    <g>
      <path d="M-26,-12H26C24,-2 14,0 0,0C-14,0 -24,-2 -26,-12Z" fill={a.main} />
      <ellipse cx={0} cy={-12} rx={26} ry={4} fill="#9fc3cf" />
      <ellipse cx={-6} cy={-13} rx={10} ry={1.4} fill="#d6ecf2" opacity={0.7} />
      {life.flowers.slice(0, 3).map((species, i) => (
        <g key={i} transform={`translate(${xs[i]} ${i === 2 ? -14 : -12})`}>
          <CutFlower species={species} length={0} angle={0} size={0.8} />
        </g>
      ))}
    </g>
  );
}

function MusicBox({ a, life }: Draw) {
  return (
    <g>
      <rect x={-18} y={-16} width={36} height={16} rx={2} fill={a.main} />
      <rect x={-18} y={-16} width={36} height={3} fill={a.light} />
      <path d="M-12,-8h24" stroke={a.shade} strokeWidth={1.4} />
      <circle cx={0} cy={-8} r={2.2} fill="#c49a4a" />
      {life.playing ? (
        <g>
          <path d="M-18,-16L-16,-34H16L18,-16Z" fill={a.shade} opacity={0.9} />
          <path d="M-14,-18L-12,-30H12L14,-18Z" fill="#c3a6a0" />
          <circle cx={0} cy={-22} r={3} fill="#f4f1ea" />
          <MusicNotes x={10} y={-34} />
        </g>
      ) : (
        <rect x={-19} y={-21} width={38} height={6} rx={2} fill={a.shade} />
      )}
      <path d="M18,-8h5M23,-11v6" stroke="#c49a4a" strokeWidth={1.6} strokeLinecap="round" />
    </g>
  );
}

function Candles({ a, life }: Draw) {
  const lit = life.on;
  return (
    <g>
      {[-10, 10].map((x, i) => (
        <g key={x}>
          <ellipse cx={x} cy={-2} rx={7} ry={2.5} fill={a.shade} />
          <rect x={x - 3} y={-18} width={6} height={16} fill={a.main} />
          <rect x={x - 2.5} y={-18 - (i ? 22 : 28)} width={5} height={i ? 22 : 28} fill={PAPER} />
          {lit ? <path d={`M${x},${-18 - (i ? 22 : 28) - 2}c-4,-6 0,-12 0,-12c0,0 4,6 0,12Z`} fill="#f0b34a" /> : null}
        </g>
      ))}
    </g>
  );
}

function Books({ a, b }: Draw) {
  return (
    <g>
      <rect x={-22} y={-9} width={44} height={9} fill={a.main} />
      <rect x={-18} y={-17} width={38} height={8} fill="#526d58" />
      <rect x={-20} y={-25} width={34} height={8} fill={b === a ? "#d8bb76" : b.main} />
      <path d="M-22,-4.5H22" stroke={a.light} strokeWidth={1} />
    </g>
  );
}

function MantelClock({ a }: Draw) {
  return (
    <g>
      <path d="M-22,0V-30Q0,-50 22,-30V0Z" fill={a.main} />
      <circle cx={0} cy={-24} r={12} fill={PAPER} />
      <path d="M0,-24v-8M0,-24l5,3" stroke="#3d3a38" strokeWidth={1.6} />
      <rect x={-24} y={-4} width={48} height={4} fill={a.shade} />
    </g>
  );
}

function TableLamp({ a, b, lit }: Draw) {
  return (
    <g>
      <path d="M-12,0C-18,-12 -14,-26 -4,-30H4C14,-26 18,-12 12,0Z" fill={a.main} />
      <path d="M0,-30V-40" stroke="#5b5b60" strokeWidth={2} />
      <path d="M-22,-40L-14,-70H14L22,-40Z" fill={lit ? LIGHT : b.main} />
      <path d="M-22,-40H22" stroke={lit ? "#f0c069" : b.shade} strokeWidth={2} />
    </g>
  );
}

function Teapot({ a, life }: Draw) {
  return (
    <g>
      {life.tea ? (
        <g className={styles.steam}>
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${30 + i * 3},-36c-6,-8 6,-14 0,-22`} stroke="#f4f1ea" strokeWidth={3} fill="none" strokeLinecap="round" />
          ))}
        </g>
      ) : null}
      <path d="M-16,0C-22,-10 -20,-26 0,-28C20,-26 22,-10 16,0Z" fill={a.main} />
      <path d="M16,-18c10,-2 14,-12 16,-16" stroke={a.main} strokeWidth={4} fill="none" />
      <path d="M-16,-20c-10,0 -10,14 -2,14" stroke={a.main} strokeWidth={3.5} fill="none" />
      <ellipse cx={0} cy={-28} rx={10} ry={3} fill={a.shade} />
      <circle cx={0} cy={-33} r={3} fill={a.shade} />
      <path d="M-10,-18c4,-4 10,-4 14,0" stroke={a.light} strokeWidth={2} fill="none" />
    </g>
  );
}

function FruitBowl({ a }: Draw) {
  return (
    <g>
      {[-10, 2, 12, -3].map((x, i) => (
        <circle key={i} cx={x} cy={i === 3 ? -24 : -16} r={8} fill={i % 2 ? "#d8bb76" : "#c9603f"} />
      ))}
      <path d="M-24,-12H24C22,-2 14,0 0,0C-14,0 -22,-2 -24,-12Z" fill={a.main} />
      <path d="M-24,-12H24" stroke={a.shade} strokeWidth={2} />
    </g>
  );
}

function PlaceSettings({ a }: Draw) {
  return (
    <g>
      {[-18, 18].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={-2} rx={16} ry={4} fill={a.main} stroke={a.shade} strokeWidth={1} />
          <path d={`M${x - 6},-6h12l-2,-10h-8Z`} fill={a.main} stroke={a.shade} strokeWidth={1} />
        </g>
      ))}
    </g>
  );
}

function Kettle({ a }: Draw) {
  return (
    <g>
      <path d="M-18,0C-20,-20 -10,-30 0,-30C10,-30 20,-20 18,0Z" fill={a.main} />
      <path d="M18,-12l14,-14" stroke={a.main} strokeWidth={5} strokeLinecap="round" />
      <path d="M-12,-30c4,-14 20,-14 24,0" stroke="#3d3a38" strokeWidth={3} fill="none" />
      <path d="M-12,-10c2,-8 6,-12 10,-14" stroke={a.light} strokeWidth={3} fill="none" />
    </g>
  );
}

function Canisters({ a }: Draw) {
  return (
    <g>
      {[
        [-16, 34],
        [0, 44],
        [16, 28],
      ].map(([x, h]) => (
        <g key={x}>
          <rect x={x - 7} y={-h} width={14} height={h} rx={2} fill={a.main} stroke={a.shade} strokeWidth={1} />
          <rect x={x - 7.5} y={-h - 4} width={15} height={5} rx={1.5} fill={a.shade} />
        </g>
      ))}
    </g>
  );
}

function TrailingPlant({ a }: Draw) {
  return (
    <g>
      <path d="M-10,-20C-28,-14 -30,6 -26,22M8,-22C26,-16 30,0 28,18" stroke="#5f8a55" strokeWidth={3} fill="none" />
      {[
        [-26, 20],
        [-28, 4],
        [28, 16],
        [26, 0],
        [-8, -32],
        [8, -34],
        [0, -40],
      ].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx={7} ry={5} fill={i % 2 ? "#7f9a6c" : "#5f8a55"} />
      ))}
      <path d="M-14,0L-16,-24H16L14,0Z" fill={a.main} />
    </g>
  );
}

function StarLantern({ a, lit }: Draw) {
  return (
    <g>
      <path d="M0,-52v-6" stroke={a.shade} strokeWidth={2} />
      <path d="M-14,-44L0,-52L14,-44Z" fill={a.main} />
      <rect x={-12} y={-44} width={24} height={40} rx={3} fill={lit ? "#ffe3a8" : "#d8cfbe"} stroke={a.main} strokeWidth={3} />
      {[
        [-5, -34],
        [5, -26],
        [-3, -16],
        [6, -12],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x},${y - 3}l1,2l2,0l-1.5,1.5l.5,2l-2,-1l-2,1l.5,-2l-1.5,-1.5l2,0Z`} fill={lit ? "#f0b34a" : a.shade} />
      ))}
      <rect x={-14} y={-4} width={28} height={4} fill={a.main} />
    </g>
  );
}

function FireflyJar({ lit }: Draw) {
  return (
    <g>
      <path d="M-14,0V-30Q-14,-36 -8,-36H8Q14,-36 14,-30V0Z" fill={lit ? "#fff0c2" : "#e5ecd9"} opacity={0.85} stroke="#c8d0bc" strokeWidth={1.5} />
      <rect x={-10} y={-42} width={20} height={7} rx={2} fill="#b78d67" />
      {[
        [-6, -10],
        [5, -18],
        [-2, -26],
        [6, -6],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2.4} fill={lit ? "#f0b34a" : "#c9b46a"} />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------ wall */

type WallDraw = { x: number; y: number; width: number; height: number; a: Swatch; b: Swatch; lit: boolean; life: PieceLife };

/** The notes board: cork in a frame, with the latest note pinned on it, in its own hand. */
function NotesBoard({ x, y, width, height, a, life }: WallDraw) {
  const m = 14;
  const w = width - m * 2;
  const h = height - m * 2 - 16;
  const words = (life.note ?? "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (last + " " + word).length <= 12) lines[lines.length - 1] = `${last} ${word}`;
    else if (lines.length < 4) lines.push(word.length > 12 ? `${word.slice(0, 11)}…` : word);
    else break;
  }
  return (
    <g>
      <rect x={x + m + 3} y={y + m + 4} width={w} height={h} fill="#000" opacity={0.08} />
      <rect x={x + m} y={y + m} width={w} height={h} rx={3} fill={a.main} />
      <rect x={x + m + 6} y={y + m + 6} width={w - 12} height={h - 12} fill="#c9a06e" />
      {Array.from({ length: 14 }, (_, i) => (
        <circle key={i} cx={x + m + 12 + ((i * 23) % (w - 24))} cy={y + m + 12 + ((i * 37) % (h - 24))} r={1.1} fill="#a97f52" opacity={0.6} />
      ))}
      {life.note ? (
        <g transform={`rotate(-3 ${x + width / 2} ${y + m + h / 2})`}>
          <rect x={x + m + 12} y={y + m + 14} width={w - 24} height={h - 30} fill="#fbf6e9" />
          <circle cx={x + width / 2} cy={y + m + 18} r={3} fill="#c9603f" />
          {lines.map((line, i) => (
            <text key={i} x={x + m + 18} y={y + m + 36 + i * 15} fontSize={12} fill="#4a4038" style={{ fontFamily: "var(--font-hand, cursive)" }}>
              {line}
            </text>
          ))}
        </g>
      ) : (
        <g>
          <rect x={x + m + 16} y={y + m + 18} width={w * 0.42} height={h * 0.36} fill="#fbf6e9" transform={`rotate(4 ${x + m + 16} ${y + m + 18})`} />
          <circle cx={x + m + 16 + w * 0.21} cy={y + m + 22} r={2.6} fill="#526d58" />
        </g>
      )}
    </g>
  );
}

function Sconce({ x, y, width, height, a, lit }: WallDraw) {
  const cx = x + width / 2;
  const cy = y + height * 0.55;
  return (
    <g>
      <rect x={cx - 10} y={cy} width={20} height={30} rx={6} fill={a.main} />
      <path d={`M${cx},${cy + 10}h-20`} stroke={a.main} strokeWidth={4} />
      <rect x={cx - 26} y={cy - 22} width={12} height={24} fill={PAPER} />
      <path d={`M${cx - 20},${cy - 24}c-5,-7 0,-14 0,-14c0,0 5,7 0,14Z`} fill={lit ? "#f0b34a" : "#d8cfbe"} />
    </g>
  );
}

function Frame({ x, y, width, height, a, children }: WallDraw & { children: ReactNode }) {
  const m = 16;
  return (
    <g>
      <rect x={x + m - 4} y={y + m - 2} width={width - m * 2 + 8} height={height - m * 2 + 8} fill="#000" opacity={0.08} />
      <rect x={x + m - 6} y={y + m - 6} width={width - m * 2 + 12} height={height - m * 2 + 12} fill={a.main} />
      <rect x={x + m - 6} y={y + m - 6} width={width - m * 2 + 12} height={4} fill={a.light} />
      <svg x={x + m} y={y + m} width={width - m * 2} height={height - m * 2} viewBox="0 0 100 100" preserveAspectRatio="none">
        {children}
      </svg>
    </g>
  );
}

function MeadowPainting(p: WallDraw) {
  return (
    <Frame {...p}>
      <rect width={100} height={100} fill="#cfe0e6" />
      <path d="M0,58Q30,44 60,54T100,50V100H0Z" fill="#a9be98" />
      <path d="M0,72Q40,60 100,70V100H0Z" fill="#7f9a6c" />
      <circle cx={78} cy={26} r={8} fill="#f2e3b4" />
      <path d="M60,62h12v-10l6,-6l6,6v10z" fill="#e6d8b8" />
      {[14, 26, 40, 30].map((x, i) => (
        <circle key={i} cx={x} cy={80 + (i % 2) * 6} r={2.5} fill={i % 2 ? "#d9a3a4" : "#f2e3b4"} />
      ))}
    </Frame>
  );
}

function StillLife(p: WallDraw) {
  return (
    <Frame {...p}>
      <rect width={100} height={100} fill="#4a3f3a" />
      <rect y={70} width={100} height={30} fill="#6e4c33" />
      <path d="M30,72C22,60 26,36 40,34C54,36 58,60 50,72Z" fill="#c9b07a" />
      <circle cx={64} cy={64} r={9} fill="#a9be98" />
      <circle cx={76} cy={66} r={8} fill="#d8bb76" />
    </Frame>
  );
}

function ButterflyFrame(p: WallDraw) {
  return (
    <Frame {...p}>
      <rect width={100} height={100} fill="#efe8da" />
      <path d="M50,50C30,20 10,30 18,48C10,64 34,72 50,52C66,72 90,64 82,48C90,30 70,20 50,50Z" fill="#6f8fc7" />
      <path d="M50,30V72" stroke="#2e2b29" strokeWidth={3} />
    </Frame>
  );
}

function GiltMirror({ x, y, width, height, a }: WallDraw) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const r = Math.min(width, height) / 2 - 14;
  return (
    <g>
      <circle cx={cx + 3} cy={cy + 4} r={r + 8} fill="#000" opacity={0.08} />
      <circle cx={cx} cy={cy} r={r + 8} fill={a.main} />
      <circle cx={cx} cy={cy} r={r + 2} fill={a.shade} />
      <circle cx={cx} cy={cy} r={r} fill="#d6dde3" />
      <path d={`M${cx - r * 0.5},${cy - r * 0.2}l${r * 0.4},${-r * 0.4}M${cx - r * 0.3},${cy + r * 0.1}l${r * 0.5},${-r * 0.5}`} stroke="#fff" strokeWidth={3} opacity={0.6} strokeLinecap="round" />
    </g>
  );
}

function WallClock({ x, y, width, height, a }: WallDraw) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  return (
    <g>
      <circle cx={cx + 2} cy={cy + 3} r={36} fill="#000" opacity={0.08} />
      <circle cx={cx} cy={cy} r={36} fill={a.main} />
      <circle cx={cx} cy={cy} r={29} fill={PAPER} />
      {Array.from({ length: 12 }, (_, i) => {
        const t = (i / 12) * Math.PI * 2;
        return <circle key={i} cx={cx + Math.sin(t) * 24} cy={cy - Math.cos(t) * 24} r={1.6} fill="#3d3a38" />;
      })}
      <path d={`M${cx},${cy}v-18M${cx},${cy}l12,6`} stroke="#3d3a38" strokeWidth={2.4} strokeLinecap="round" />
    </g>
  );
}

function WallShelf({ x, y, width, height, a }: WallDraw) {
  const sy = y + height - 46;
  return (
    <g>
      <rect x={x + 10} y={sy} width={width - 20} height={10} fill={a.main} />
      <rect x={x + 10} y={sy} width={width - 20} height={3} fill={a.light} />
      {[x + 30, x + width - 30].map((bx) => (
        <path key={bx} d={`M${bx},${sy + 10}v22l-12,-22`} stroke={a.shade} strokeWidth={4} fill="none" />
      ))}
    </g>
  );
}

function PlateRack({ x, y, width, height, a, b }: WallDraw) {
  const x0 = x + 14;
  const x1 = x + width - 14;
  const rows = [y + height * 0.34, y + height * 0.62, y + height * 0.9];
  const plates = [b.main, "#a6b7d9", b.main, "#d9a3a4", b.main];
  return (
    <g>
      <rect x={x0} y={y + 40} width={10} height={height - 40} fill={a.main} />
      <rect x={x1 - 10} y={y + 40} width={10} height={height - 40} fill={a.main} />
      {rows.map((ry, row) => (
        <g key={ry}>
          {row < 2
            ? plates.map((p, i) => (
                <g key={i}>
                  <circle cx={x0 + 24 + i * ((x1 - x0 - 48) / 4)} cy={ry - 26} r={20} fill={p} stroke={b.shade} strokeWidth={1.5} />
                  <circle cx={x0 + 24 + i * ((x1 - x0 - 48) / 4)} cy={ry - 26} r={11} fill="none" stroke={row ? "#6566a5" : "#526d58"} strokeWidth={1.5} opacity={0.7} />
                </g>
              ))
            : [0.2, 0.5, 0.8].map((f, i) => {
                const cx = x0 + (x1 - x0) * f;
                return (
                  <g key={f}>
                    <path d={`M${cx - 12},${ry}v-30q0,-10 12,-10q12,0 12,10v30Z`} fill={i === 1 ? "#a9be98" : b.main} />
                    <path d={`M${cx + 12},${ry - 30}q12,4 0,18`} stroke={i === 1 ? "#a9be98" : b.main} strokeWidth={4} fill="none" />
                  </g>
                );
              })}
          <rect x={x0} y={ry} width={x1 - x0} height={10} fill={a.main} />
          <path d={`M${x0 + 4},${ry - 6}H${x1 - 4}`} stroke={a.main} strokeWidth={3} />
        </g>
      ))}
    </g>
  );
}

function PanRail({ x, y, width, height, a }: WallDraw) {
  const ry = y + 34;
  return (
    <g>
      <path d={`M${x + 12},${ry}H${x + width - 12}`} stroke={a.main} strokeWidth={6} strokeLinecap="round" />
      {[0.18, 0.42, 0.66, 0.86].map((f, i) => {
        const cx = x + width * f;
        const r = [22, 28, 18, 24][i];
        return (
          <g key={f}>
            <path d={`M${cx},${ry}v${14 + i * 4}`} stroke="#5b5b60" strokeWidth={2.5} />
            <path d={`M${cx},${ry + 14 + i * 4}v${height * 0.2}`} stroke={a.shade} strokeWidth={5} strokeLinecap="round" />
            <circle cx={cx} cy={ry + 14 + i * 4 + height * 0.2 + r} r={r} fill={a.main} />
            <circle cx={cx - r * 0.3} cy={ry + 14 + i * 4 + height * 0.2 + r * 0.7} r={r * 0.4} fill={a.light} opacity={0.5} />
          </g>
        );
      })}
    </g>
  );
}

function Wreath({ x, y, width, height }: WallDraw) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  return (
    <g>
      <path d={`M${cx},${y + 14}V${cy - 40}`} stroke="#c9603f" strokeWidth={3} />
      {Array.from({ length: 14 }, (_, i) => {
        const t = (i / 14) * Math.PI * 2;
        return <ellipse key={i} cx={cx + Math.sin(t) * 34} cy={cy - Math.cos(t) * 34} rx={13} ry={8} transform={`rotate(${(t * 180) / Math.PI} ${cx + Math.sin(t) * 34} ${cy - Math.cos(t) * 34})`} fill={i % 2 ? "#47664a" : "#5f8a55"} />;
      })}
      {[0.3, 1.6, 2.6, 4.2, 5.4].map((t) => (
        <circle key={t} cx={cx + Math.sin(t) * 34} cy={cy - Math.cos(t) * 34} r={4} fill="#c9603f" />
      ))}
      <path d={`M${cx - 12},${cy + 34}l12,-8l12,8l-6,14h-12Z`} fill="#c9603f" />
    </g>
  );
}

function Bunting({ x, y, width, a }: WallDraw) {
  const flags = 7;
  const colours = [a.main, "#f2e3b4", "#a9be98", "#a6b7d9"];
  return (
    <g>
      <path d={`M${x + 10},${y + 30}Q${x + width / 2},${y + 70} ${x + width - 10},${y + 30}`} stroke="#8a6847" strokeWidth={2} fill="none" />
      {Array.from({ length: flags }, (_, i) => {
        const f = (i + 0.5) / flags;
        const fx = x + 10 + (width - 20) * f;
        const fy = y + 30 + 40 * 4 * f * (1 - f) * 0.5 * 2;
        return <path key={i} d={`M${fx - 12},${fy}h24l-12,26Z`} fill={colours[i % colours.length]} />;
      })}
    </g>
  );
}

/* ------------------------------------------------------------ rugs and curtains */

function Rug({ grid, p, t, a, b }: { grid: RoomGrid; p: WorldPlacement; t: FurnishingInfo; a: Swatch; b: Swatch }) {
  if (p.col == null || p.row == null) return null;
  const { cols, rows } = grid.floor;
  const u0 = (p.col + 0.08) / cols;
  const u1 = (p.col + t.w - 0.08) / cols;
  const v0 = (p.row + 0.12) / rows;
  const v1 = (p.row + t.d - 0.12) / rows;
  const at = (u: number, v: number) => floorPoint(u, v);
  if (t.id === "rug-braided" || t.id === "rug-sheepskin") {
    // an oval, laid on the floor's own perspective
    const ring = (k: number) =>
      Array.from({ length: 28 }, (_, i) => {
        const th = (i / 28) * Math.PI * 2;
        const q = at((u0 + u1) / 2 + Math.cos(th) * ((u1 - u0) / 2) * k, (v0 + v1) / 2 + Math.sin(th) * ((v1 - v0) / 2) * k);
        return `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
      }).join(" ");
    if (t.id === "rug-sheepskin") {
      return <polygon points={ring(1)} fill={a.main} stroke={a.shade} strokeWidth={3} strokeDasharray="10 6" />;
    }
    return (
      <g>
        <polygon points={ring(1)} fill={a.shade} />
        <polygon points={ring(0.84)} fill={b.main} />
        <polygon points={ring(0.66)} fill={a.main} />
        <polygon points={ring(0.46)} fill={b.light} />
        <polygon points={ring(0.26)} fill={a.light} />
      </g>
    );
  }
  const quad = (ua: number, ub: number, va: number, vb: number) =>
    [at(ua, va), at(ub, va), at(ub, vb), at(ua, vb)].map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");
  const stripes = 6;
  return (
    <g>
      <polygon points={quad(u0, u1, v0, v1)} fill={b.main} />
      {Array.from({ length: stripes }, (_, i) => {
        const ua = u0 + ((u1 - u0) * (i * 2 + 1)) / (stripes * 2 + 1);
        const ub = u0 + ((u1 - u0) * (i * 2 + 2)) / (stripes * 2 + 1);
        return <polygon key={i} points={quad(ua, ub, v0, v1)} fill={a.main} />;
      })}
      <polygon points={quad(u0, u1, v1 - 0.01, v1)} fill={a.shade} />
    </g>
  );
}

function Curtains({ room, t, a, b }: { room: RoomId; t: FurnishingInfo; a: Swatch; b: Swatch }) {
  const f = WINDOW_FRAMES[room];
  const top = f.y0 - 18;
  const bottom = t.id === "curtains-velvet" ? f.y1 + 60 : f.y1 + 30;
  const rod = t.id === "curtains-velvet" ? b.main : "#7a5a3c";
  const panel = (x0: number, x1: number, side: -1 | 1) => {
    const tie = top + (bottom - top) * 0.55;
    const inner = side < 0 ? x1 : x0;
    const outer = side < 0 ? x0 : x1;
    return (
      <g>
        <path d={`M${outer},${top}H${inner}C${inner - side * 18},${tie - 40} ${inner - side * 30},${tie} ${inner - side * 26},${tie}C${inner - side * 20},${tie + 40} ${inner},${bottom - 30} ${inner + side * 4},${bottom}H${outer}Z`} fill={a.main} />
        {[0.25, 0.55, 0.8].map((k) => (
          <path key={k} d={`M${outer + (inner - outer) * k},${top + 4}V${bottom - 4}`} stroke={a.shade} strokeWidth={3} opacity={0.6} />
        ))}
        <path d={`M${outer},${tie}H${inner - side * 24}`} stroke={a.light} strokeWidth={5} strokeLinecap="round" />
      </g>
    );
  };
  return (
    <g>
      {panel(f.x0 - 44, f.x0 + 18, -1)}
      {panel(f.x1 - 18, f.x1 + 44, 1)}
      <path d={`M${f.x0 - 56},${top}H${f.x1 + 56}`} stroke={rod} strokeWidth={6} strokeLinecap="round" />
      {[f.x0 - 58, f.x1 + 58].map((x) => (
        <circle key={x} cx={x} cy={top} r={6} fill={rod} />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------ one piece */

const FLOOR: Partial<Record<FurnishingId, (p: Draw) => ReactNode>> = {
  "settee-linen": Settee,
  "sofa-camelback": Camelback,
  "sofa-chesterfield": Chesterfield,
  "armchair-wingback": Wingback,
  "armchair-cane": CaneChair,
  "table-coffee": CoffeeTable,
  "table-side": SideTable,
  "bookshelf-tall": Bookshelf,
  "cabinet-record": RecordCabinet,
  "lamp-floor": FloorLamp,
  "table-farmhouse": FarmhouseTable,
  "table-bistro": BistroTable,
  "chair-ladderback": LadderChair,
  "chair-spindle": SpindleChair,
  "dresser-painted": PaintedDresser,
  "cabinet-kitchen": KitchenCabinet,
  "trolley-herbs": HerbTrolley,
  "bed-brass": BrassBed,
  "bed-carved": CarvedBed,
  "bedside-table": BedsideTable,
  "dresser-chest": ChestOfDrawers,
  "wardrobe-painted": PaintedWardrobe,
  "chest-blanket": BlanketChest,
  "plant-fern": Fern,
  "plant-olive": Olive,
  "vase-ceramic": Vase,
  "vase-bud": BudVase,
  candles: Candles,
  "books-stack": Books,
  "clock-mantel": MantelClock,
  "lamp-table": TableLamp,
  teapot: Teapot,
  "bowl-fruit": FruitBowl,
  "table-setting": PlaceSettings,
  kettle: Kettle,
  canisters: Canisters,
  "plant-trailing": TrailingPlant,
  "lantern-star": StarLantern,
  "jar-fireflies": FireflyJar,
  "music-box": MusicBox,
  "jug-stoneware": StonewareJug,
  "vase-crystal": CrystalVase,
  "bowl-floating": FloatingBowl,
};

const WALL: Partial<Record<FurnishingId, (p: WallDraw) => ReactNode>> = {
  "lamp-sconce": Sconce,
  "painting-meadow": MeadowPainting,
  "painting-still-life": StillLife,
  "frame-butterfly": ButterflyFrame,
  "mirror-gilt": GiltMirror,
  "clock-wall": WallClock,
  "shelf-wall": WallShelf,
  "plate-rack": PlateRack,
  "rail-copper": PanRail,
  "wreath-winter": Wreath,
  "garland-summer": Bunting,
  "board-notes": NotesBoard,
};

export type PieceProps = {
  room: RoomId;
  grid: RoomGrid;
  p: WorldPlacement;
  t: FurnishingInfo;
  at: PieceLayout;
  /** Lit: its own light is on (house/life.ts). */
  lit: boolean;
  /** Its flowers, tea, places, music, note. */
  life?: PieceLife;
  /** Drawn faint, as a preview of where it would go. */
  ghost?: boolean;
};

/** One placed piece, wherever it is. */
export function Piece({ room, grid, p, t, at, lit, life = NO_LIFE, ghost }: PieceProps) {
  const { primary: a, secondary: b } = pieceColours(t.id, p.materials);
  const glowing = lit && t.glow;
  let art: ReactNode = null;
  if (p.layer === "rug") art = <Rug grid={grid} p={p} t={t} a={a} b={b} />;
  else if (p.layer === "window") art = <Curtains room={room} t={t} a={a} b={b} />;
  else if (p.layer === "wall" && p.col != null && p.row != null) {
    const draw = WALL[t.id];
    art = draw ? draw({ ...wallRect(grid, p.col, p.row, t.w, t.d), a, b, lit: glowing, life }) : null;
  } else {
    const draw = FLOOR[t.id];
    const W = t.layer === "surface" ? 56 : t.w * CELL_WIDTH * 0.92;
    const H = FURNISHING_HEIGHT[t.id] ?? 100;
    const flip = p.flipped ? -1 : 1;
    art = draw ? (
      <g transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) scale(${(at.scale * flip).toFixed(3)} ${at.scale.toFixed(3)})`}>{draw({ W, H, a, b, lit: glowing, life })}</g>
    ) : null;
  }
  return <g opacity={ghost ? 0.55 : undefined}>{art}</g>;
}

/** The light lamps and candles give, above the room's evening tint. */
export function PieceGlow({ id, t, at }: { id: string; t: FurnishingInfo; at: PieceLayout }) {
  const H = (FURNISHING_HEIGHT[t.id] ?? 60) * at.scale;
  const big = t.layer === "floor" || t.layer === "wall";
  return <Glow id={id} cx={at.x} cy={t.layer === "wall" ? at.y - 70 : at.y - H * 0.85} r={big ? 260 : 150} strength={big ? 0.7 : 0.5} />;
}

/** Each piece's drawing, for icons in lists. */
export const PIECE_ART: Partial<Record<FurnishingId, { kind: "floor"; draw: (p: Draw) => ReactNode } | { kind: "wall"; draw: (p: WallDraw) => ReactNode }>> = {
  ...Object.fromEntries(Object.entries(FLOOR).map(([id, draw]) => [id, { kind: "floor" as const, draw: draw! }])),
  ...Object.fromEntries(Object.entries(WALL).map(([id, draw]) => [id, { kind: "wall" as const, draw: draw! }])),
};
