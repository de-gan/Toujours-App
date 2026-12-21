/**
 * The decorations, drawn in SVG to one scale and one ground line: each
 * stands with its foot at (0, 0) in a box of DECOR_BOX (looks.ts), so any
 * decoration fits any slot that accepts its kind. Light from the upper left,
 * the same wood, stone and brass throughout.
 */
import type { CSSProperties, ReactNode } from "react";
import type { DecorId } from "../constants";
import { DECOR_BOX, LEAF } from "./looks";

const WOOD = { body: "#a5784f", shade: "#7d5636", light: "#c79a6c", dark: "#5e3f28" };
const STONE = { body: "#c9c2b3", shade: "#a39b8b", light: "#e4dfd3", dark: "#857d6e" };
const BRASS = { body: "#c49a4a", shade: "#94702f", light: "#e6c57a" };
const IRON = "#3f4a45";
const GLASS = "#f6deA0";

function Shadow({ rx, ry = 5, y = -1 }: { rx: number; ry?: number; y?: number }) {
  return <ellipse cx={0} cy={y} rx={rx} ry={ry} fill="#2c3a23" opacity={0.24} />;
}

function BenchGarden() {
  return (
    <g>
      <Shadow rx={50} ry={6} />
      {/* back legs */}
      <rect x={-44} y={-58} width={5} height={58} rx={1.5} fill={WOOD.shade} />
      <rect x={39} y={-58} width={5} height={58} rx={1.5} fill={WOOD.dark} />
      {/* backrest slats */}
      {[-56, -46, -36].map((y) => (
        <g key={y}>
          <rect x={-48} y={y} width={96} height={7} rx={2} fill={WOOD.body} />
          <rect x={-48} y={y} width={96} height={2.2} rx={1} fill={WOOD.light} />
        </g>
      ))}
      {/* seat */}
      <path d="M-52,-26L52,-26L48,-18L-48,-18Z" fill={WOOD.light} />
      <rect x={-48} y={-18} width={96} height={5} fill={WOOD.shade} />
      {/* front legs and arms */}
      <rect x={-46} y={-14} width={6} height={14} rx={1.5} fill={WOOD.body} />
      <rect x={40} y={-14} width={6} height={14} rx={1.5} fill={WOOD.shade} />
      <path d="M-52,-34C-52,-38 -42,-38 -40,-34L-40,-26L-52,-26Z" fill={WOOD.body} />
      <path d="M52,-34C52,-38 42,-38 40,-34L40,-26L52,-26Z" fill={WOOD.shade} />
    </g>
  );
}

function BenchCarved() {
  return (
    <g>
      <Shadow rx={52} ry={6} />
      <path d="M-46,-24L-46,-60C-30,-72 30,-72 46,-60L46,-24Z" fill="#6f4a30" />
      <path d="M-40,-28L-40,-56C-26,-65 26,-65 40,-56L40,-28Z" fill="#8a5f3e" />
      {/* the vine worked into the back */}
      <path d="M-34,-40C-24,-54 -10,-34 0,-48C10,-60 22,-38 34,-50" stroke="#5e3f28" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      {[[-24, -50], [-6, -40], [12, -54], [26, -44]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx={4} ry={2.4} fill="#5e3f28" transform={`rotate(${i % 2 ? 30 : -30} ${x} ${y})`} />
      ))}
      <path d="M-54,-26L54,-26L50,-17L-50,-17Z" fill={WOOD.light} />
      <rect x={-50} y={-17} width={100} height={5} fill="#6f4a30" />
      <path d="M-48,-12L-44,0L-38,0L-40,-12ZM48,-12L44,0L38,0L40,-12Z" fill="#5e3f28" />
      <path d="M-54,-38C-58,-30 -54,-26 -48,-26L-46,-36Z" fill="#7a5235" />
      <path d="M54,-38C58,-30 54,-26 48,-26L46,-36Z" fill="#5e3f28" />
    </g>
  );
}

function SwingOak() {
  return (
    <g>
      <Shadow rx={26} ry={4} y={-2} />
      <path d="M-22,-152L-20,-34M22,-152L20,-34" stroke="#cdb98e" strokeWidth={2} />
      <path d="M-22,-152L-20,-34" stroke="#a8946a" strokeWidth={1} strokeDasharray="2 3" />
      <rect x={-27} y={-36} width={54} height={8} rx={2} fill={WOOD.body} />
      <rect x={-27} y={-36} width={54} height={2.5} rx={1} fill={WOOD.light} />
      <rect x={-27} y={-29} width={54} height={3} fill={WOOD.dark} />
    </g>
  );
}

function LanternBrass() {
  return (
    <g>
      <Shadow rx={12} ry={3} />
      <rect x={-2.5} y={-64} width={5} height={64} fill={IRON} />
      <rect x={-7} y={-4} width={14} height={4} rx={1} fill={IRON} />
      <path d="M-11,-64L11,-64L8,-68L-8,-68Z" fill={BRASS.shade} />
      <rect x={-9} y={-90} width={18} height={24} rx={2} fill={GLASS} />
      <path d="M-9,-90h18v24h-18ZM0,-90v24" stroke={BRASS.shade} strokeWidth={1.8} fill="none" />
      <path d="M-12,-90L0,-98L12,-90Z" fill={BRASS.body} />
      <path d="M-12,-90L0,-98L0,-90Z" fill={BRASS.light} />
      <circle cx={0} cy={-99} r={2} fill={BRASS.shade} />
    </g>
  );
}

function LanternPaper() {
  return (
    <g>
      <Shadow rx={12} ry={3} />
      <path d="M-14,0L-14,-96C-14,-104 8,-104 10,-96" stroke={IRON} strokeWidth={3} fill="none" strokeLinecap="round" />
      <path d="M10,-96L10,-90" stroke={IRON} strokeWidth={1.4} />
      <g transform="translate(10 -76)">
        <ellipse cx={0} cy={0} rx={13} ry={15} fill="#f4e4c2" />
        <path d="M-13,0A13,15 0 0 1 0,-15A6,15 0 0 0 0,15A13,15 0 0 1 -13,0Z" fill="#fff5dc" opacity={0.7} />
        <path d="M-12.5,-5h25M-12.5,5h25" stroke="#d9c49a" strokeWidth={1} />
        <rect x={-5} y={-17} width={10} height={3} rx={1} fill="#a1453b" />
        <rect x={-5} y={14} width={10} height={3} rx={1} fill="#a1453b" />
      </g>
    </g>
  );
}

function FountainStone() {
  return (
    <g>
      <Shadow rx={50} ry={7} />
      <path d="M-48,-22C-48,-6 48,-6 48,-22L44,-6C40,2 -40,2 -44,-6Z" fill={STONE.shade} />
      <ellipse cx={0} cy={-22} rx={48} ry={10} fill={STONE.body} />
      <ellipse cx={0} cy={-22} rx={40} ry={7} fill="#86aebb" />
      <ellipse cx={-10} cy={-24} rx={16} ry={2.4} fill="#c3dde3" opacity={0.7} />
      <rect x={-6} y={-70} width={12} height={48} fill={STONE.body} />
      <rect x={2} y={-70} width={4} height={48} fill={STONE.shade} />
      <path d="M-24,-70C-24,-60 24,-60 24,-70L22,-64C18,-58 -18,-58 -22,-64Z" fill={STONE.shade} />
      <ellipse cx={0} cy={-70} rx={24} ry={6} fill={STONE.light} />
      <ellipse cx={0} cy={-70} rx={18} ry={4} fill="#86aebb" />
      <rect x={-3} y={-96} width={6} height={26} rx={2} fill={STONE.body} />
      <circle cx={0} cy={-98} r={5} fill={STONE.light} />
      {/* falling water: the one moving part, see world.module.css .trickle */}
      <path data-water d="M-17,-67C-22,-56 -26,-42 -28,-26M17,-67C22,-56 26,-42 28,-26" stroke="#d8eef2" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeDasharray="5 6" />
    </g>
  );
}

function ArchRoses() {
  const roses: [number, number, string][] = [
    [-46, -60, "#d95f72"], [-48, -104, "#f0a2b2"], [-34, -138, "#d95f72"], [-6, -152, "#f0a2b2"], [24, -146, "#d95f72"],
    [44, -118, "#f0a2b2"], [48, -78, "#d95f72"], [-44, -30, "#f0a2b2"], [46, -40, "#f0a2b2"],
  ];
  return (
    <g>
      <Shadow rx={54} ry={6} />
      <path d="M-50,0L-50,-100C-50,-170 50,-170 50,-100L50,0" stroke="#f1ece2" strokeWidth={6} fill="none" />
      <path d="M-40,0L-40,-100C-40,-158 40,-158 40,-100L40,0" stroke="#ddd5c6" strokeWidth={4} fill="none" />
      {[-20, -40, -60, -80].map((y) => (
        <path key={y} d={`M-50,${y}L-40,${y}M40,${y}L50,${y}`} stroke="#ddd5c6" strokeWidth={2.4} />
      ))}
      {[[-48, -84, -60], [-44, -128, -30], [-18, -150, 0], [14, -152, 20], [42, -132, 50], [48, -96, 80], [-48, -44, -80], [48, -56, 80], [-50, -14, -70], [50, -20, 70]].map(([x, y, a], i) => (
        <ellipse key={i} cx={x} cy={y} rx={9} ry={5} fill={i % 2 ? LEAF.body : LEAF.dark} transform={`rotate(${a} ${x} ${y})`} />
      ))}
      {roses.map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r={5.4} fill={c} />
          <path d="M-3,0Q0,-4.4 3,0" stroke="#9e3449" strokeOpacity={0.5} strokeWidth={1.2} fill="none" />
          <path d="M-4.6,-1.6A5,5 0 0 1 -1,-5" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.2} fill="none" />
        </g>
      ))}
    </g>
  );
}

function StonesMossy() {
  const stones: [number, number, number, number][] = [[-30, -8, 16, 7], [2, -16, 14, 6], [30, -8, 15, 6.5], [6, -2, 12, 5]];
  return (
    <g>
      {stones.map(([x, y, rx, ry], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y + 2} rx={rx} ry={ry} fill="#2c3a23" opacity={0.2} />
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={STONE.body} />
          <ellipse cx={x - rx * 0.2} cy={y - ry * 0.25} rx={rx * 0.7} ry={ry * 0.55} fill={STONE.light} />
          <path d={`M${x - rx},${y}A${rx},${ry} 0 0 0 ${x + rx * 0.2},${y + ry}`} stroke="#86a066" strokeWidth={2.4} fill="none" opacity={0.85} />
        </g>
      ))}
    </g>
  );
}

function BirdhouseCottage() {
  return (
    <g>
      <Shadow rx={12} ry={3} />
      <rect x={-3} y={-64} width={6} height={64} fill={WOOD.shade} />
      <rect x={-1} y={-64} width={2} height={64} fill={WOOD.light} opacity={0.5} />
      <rect x={-15} y={-90} width={30} height={28} fill="#ece2cc" />
      <rect x={4} y={-90} width={11} height={28} fill="#d6c9ad" />
      <path d="M-20,-88L0,-104L20,-88Z" fill="#a1453b" />
      <path d="M-20,-88L0,-104L0,-88Z" fill="#bd5a4e" />
      <circle cx={0} cy={-78} r={4.2} fill="#3a2a1d" />
      <rect x={-6} y={-70} width={12} height={2.4} rx={1} fill={WOOD.shade} />
    </g>
  );
}

function StatueHare() {
  return (
    <g>
      <Shadow rx={24} ry={4} />
      <path d="M-22,0L-20,-12L20,-12L22,0Z" fill={STONE.shade} />
      <rect x={-20} y={-14} width={40} height={4} rx={1} fill={STONE.light} />
      {/* the hare, sitting, ears up */}
      <path d="M-14,-14C-18,-26 -10,-40 2,-38C12,-37 16,-26 12,-14Z" fill={STONE.body} />
      <path d="M2,-38C12,-37 16,-26 12,-14L4,-14C8,-22 8,-32 2,-38Z" fill={STONE.shade} />
      <circle cx={6} cy={-42} r={8} fill={STONE.body} />
      <path d="M8,-42A8,8 0 0 1 4,-34A8,8 0 0 0 12,-46Z" fill={STONE.shade} />
      <path d="M2,-48C-2,-60 0,-66 3,-62C5,-58 5,-52 4,-48Z" fill={STONE.body} />
      <path d="M7,-49C8,-61 12,-65 13,-60C13,-56 11,-52 9,-48Z" fill={STONE.shade} />
      <circle cx={9} cy={-43} r={1.2} fill={STONE.dark} />
      <circle cx={-14} cy={-18} r={4} fill={STONE.light} />
    </g>
  );
}

function FencePicket() {
  const pickets = Array.from({ length: 11 }, (_, i) => -80 + i * 16);
  return (
    <g>
      <rect x={-86} y={-4} width={172} height={5} fill="#2c3a23" opacity={0.16} />
      <rect x={-86} y={-40} width={172} height={5} fill="#ddd6c6" />
      <rect x={-86} y={-18} width={172} height={5} fill="#ddd6c6" />
      {pickets.map((x) => (
        <g key={x}>
          <path d={`M${x - 5},0L${x - 5},-46L${x},-54L${x + 5},-46L${x + 5},0Z`} fill="#f4f0e6" />
          <path d={`M${x + 1.5},0L${x + 1.5},-51L${x + 5},-46L${x + 5},0Z`} fill="#d9d2c2" />
        </g>
      ))}
    </g>
  );
}

function PondLilypads() {
  // Each pad's ellipse lies to the right of its point: the whole cluster is
  // drawn 11 to the left so it sits centred in its box.
  return (
    <g transform="translate(-11 0)">
      {[[-26, -8, 16, "#5f8a55"], [16, -14, 14, "#6f9a5f"], [28, -4, 11, "#557d4c"]].map(([x, y, r, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d={`M0,0L${Number(r) * 0.95},-2A${r},${Number(r) * 0.34} 0 1 1 ${Number(r) * 0.95},2Z`} fill={String(c)} />
          <path d={`M${-Number(r) * 0.6},-2A${r},${Number(r) * 0.34} 0 0 1 ${Number(r) * 0.3},${-Number(r) * 0.32}`} stroke={LEAF.light} strokeWidth={1.2} fill="none" />
        </g>
      ))}
      <g transform="translate(-22 -12)">
        {[-40, 0, 40].map((a) => (
          <path key={a} d="M0,0C3,-3 3,-8 0,-11C-3,-8 -3,-3 0,0Z" fill="#f6eef0" transform={`rotate(${a})`} />
        ))}
        <circle cx={0} cy={-3} r={1.6} fill="#e8be4a" />
      </g>
    </g>
  );
}

function PondFootbridge() {
  return (
    <g>
      <ellipse cx={0} cy={-2} rx={58} ry={6} fill="#2f5560" opacity={0.25} />
      <path d="M-58,-4C-30,-34 30,-34 58,-4L58,2C30,-26 -30,-26 -58,2Z" fill={WOOD.body} />
      <path d="M-58,-4C-30,-34 30,-34 58,-4" stroke={WOOD.light} strokeWidth={2.2} fill="none" />
      {[-40, -20, 0, 20, 40].map((x) => (
        <path key={x} d={`M${x},${-Math.round(26 - (x * x) / 160) - 1}L${x},${-Math.round(26 - (x * x) / 160) + 6}`} stroke={WOOD.dark} strokeWidth={1.4} />
      ))}
      <path d="M-50,-12C-26,-44 26,-44 50,-12" stroke={WOOD.shade} strokeWidth={2.6} fill="none" />
      {[-44, -22, 0, 22, 44].map((x) => {
        const top = 40 - (x * x) / 110;
        const deck = 26 - (x * x) / 160;
        return <path key={`p${x}`} d={`M${x},${-deck}L${x},${-top}`} stroke={WOOD.shade} strokeWidth={2.4} />;
      })}
    </g>
  );
}

function TableBistro() {
  return (
    <g>
      <Shadow rx={30} ry={5} />
      <path d="M0,-40L0,-4M-14,0L0,-6L14,0" stroke={IRON} strokeWidth={3} fill="none" strokeLinecap="round" />
      <ellipse cx={0} cy={-42} rx={30} ry={7} fill="#e9e2d3" />
      <ellipse cx={0} cy={-40} rx={30} ry={7} fill="none" stroke={IRON} strokeWidth={1.6} />
      {/* a teapot and a cup */}
      <path d="M-14,-46C-14,-58 2,-58 2,-46Z" fill="#f4f0e6" />
      <path d="M2,-50C6,-52 8,-54 9,-56" stroke="#f4f0e6" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <path d="M-14,-51C-18,-51 -18,-46 -14,-47" stroke="#d6cdb8" strokeWidth={1.8} fill="none" />
      <circle cx={-6} cy={-58} r={1.8} fill="#d6cdb8" />
      <path d="M12,-46L12,-50L19,-50L19,-46Z" fill="#a1453b" />
    </g>
  );
}

function ChairWicker() {
  return (
    <g>
      <Shadow rx={26} ry={4} />
      <path d="M-24,-26C-28,-56 -16,-66 0,-66C16,-66 28,-56 24,-26Z" fill="#c9a26c" />
      <path d="M0,-66C16,-66 28,-56 24,-26L12,-26C16,-46 10,-60 0,-66Z" fill="#a8824f" />
      {[-56, -48, -40, -32].map((y) => (
        <path key={y} d={`M-22,${y}Q0,${y + 4} 22,${y}`} stroke="#a8824f" strokeWidth={1.2} fill="none" />
      ))}
      <path d="M-26,-28L26,-28L22,-16L-22,-16Z" fill="#d8b47e" />
      <rect x={-20} y={-24} width={40} height={6} rx={3} fill="#efe6d2" />
      <path d="M-20,-16L-22,0M20,-16L22,0" stroke="#8d6a3e" strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

const DRAWINGS: Record<DecorId, () => ReactNode> = {
  "bench-garden": BenchGarden,
  "bench-carved": BenchCarved,
  "swing-oak": SwingOak,
  "lantern-brass": LanternBrass,
  "lantern-paper": LanternPaper,
  "fountain-stone": FountainStone,
  "arch-roses": ArchRoses,
  "stones-mossy": StonesMossy,
  "birdhouse-cottage": BirdhouseCottage,
  "statue-hare": StatueHare,
  "fence-picket": FencePicket,
  "pond-lilypads": PondLilypads,
  "pond-footbridge": PondFootbridge,
  "table-bistro": TableBistro,
  "chair-wicker": ChairWicker,
};

/** A decoration in its own box, the foot at the bottom centre. */
export function DecorArt({ id, className, style }: { id: DecorId; className?: string; style?: CSSProperties }) {
  const box = DECOR_BOX[id];
  const Drawing = DRAWINGS[id];
  return (
    <svg
      viewBox={`${-box.width / 2} ${-box.height} ${box.width} ${box.height}`}
      overflow="visible"
      className={className}
      style={style}
      aria-hidden
      focusable="false"
    >
      <Drawing />
    </svg>
  );
}

/** A decoration framed for a panel or the tray. */
export function DecorPortrait({ id, className }: { id: DecorId; className?: string }) {
  const box = DECOR_BOX[id];
  const side = Math.max(box.width, box.height) + 12;
  return (
    <svg
      viewBox={`${-side / 2} ${-box.height / 2 - side / 2} ${side} ${side}`}
      className={className}
      aria-hidden
      focusable="false"
    >
      {DRAWINGS[id]()}
    </svg>
  );
}
