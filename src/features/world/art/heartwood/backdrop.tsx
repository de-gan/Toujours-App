/**
 * The Moonlit Grove's fixed scenery, drawn once to scene/heartwood.ts: a
 * hazy far wood along the horizon, the nearer woods framing the clearing on
 * either side, the clearing's floor, the stream that comes down from the
 * right, the path in from the near edge, and the old stump. No state and no
 * hooks: the page renders it on the server. What grows (the tree and what
 * its milestones bring) is drawn over it by the Grove.
 *
 * Layers: GroveBackdrop (behind everything that grows), GroveShafts (the
 * light coming through the leaves by day, over the tree, drawn by the Grove
 * for its stage), GroveForeground
 * (ferns at the near corners, never over a tap area's middle). Light from
 * the upper left; ground shadows #2c3a23 at 0.22; gradients only for light
 * and water.
 */
import type { HeartwoodStage } from "../../constants";
import { GROVE_SCENE, PATH, STREAM, TREE_ANCHORS } from "../../scene/heartwood";
import { EARTH, GROUND, SHADOW, STONE, WATER, WOOD } from "./looks";
import hw from "./heartwood.module.css";

const W = GROVE_SCENE.width;
const H = GROVE_SCENE.height;

/* ----------------------------------------------------------- the woods */

/** The far wood: soft rounded crowns along the horizon (their tops are the stars' floor, y 290). */
const FAR: [number, number, number][] = Array.from({ length: 34 }, (_, i) => {
  const x = -20 + i * 50;
  return [x, 352 + ((i * 13) % 4) * 9, 40 + ((i * 7) % 5) * 6];
});

type Tree = { x: number; base: number; w: number; lean: number };

const LEFT_TRUNKS: Tree[] = [
  { x: 52, base: 648, w: 46, lean: 6 },
  { x: 176, base: 612, w: 36, lean: -4 },
  { x: 300, base: 584, w: 30, lean: 8 },
  { x: 392, base: 556, w: 22, lean: -6 },
];
const RIGHT_TRUNKS: Tree[] = [
  { x: 1222, base: 552, w: 24, lean: 6 },
  { x: 1316, base: 594, w: 32, lean: -6 },
  { x: 1468, base: 626, w: 40, lean: 4 },
  { x: 1572, base: 664, w: 48, lean: -4 },
];

/** The nearer woods' crowns: they close the top corners (stars stay above y 30 on the left, 110 on the right). */
const LEFT_CROWN: [number, number, number][] = [
  [-20, 60, 120], [80, 20, 110], [190, -10, 110], [300, 30, 96], [380, 70, 70], [30, 170, 90], [150, 130, 96],
  [262, 120, 80], [360, 150, 58], [96, 240, 70], [-10, 280, 80], [220, 210, 60], [410, 110, 44],
];
const RIGHT_CROWN: [number, number, number][] = [
  [1620, 80, 130], [1510, 40, 120], [1400, 70, 110], [1290, 110, 92], [1210, 150, 62], [1560, 200, 100], [1440, 180, 96],
  [1330, 190, 76], [1240, 220, 50], [1600, 300, 80], [1500, 290, 70], [1390, 260, 54],
];

function trunkPath({ x, base, w, lean }: Tree, top: number): string {
  const t = w * 0.56;
  return `M${x - w / 2},${base}C${x - w / 2 + 2},${(base + top) / 2} ${x + lean - t / 2},${top + 60} ${x + lean - t / 2},${top}L${x + lean + t / 2},${top}C${x + lean + t / 2},${top + 60} ${x + w / 2 - 2},${(base + top) / 2} ${x + w / 2},${base}Z`;
}

function Woods({ trunks, crown }: { trunks: Tree[]; crown: [number, number, number][] }) {
  return (
    <g>
      {trunks.map((t, i) => (
        <ellipse key={`s${i}`} cx={t.x + 6} cy={t.base + 4} rx={t.w * 1.4} ry={t.w * 0.22} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      ))}
      {trunks.map((t, i) => (
        <g key={`t${i}`}>
          <path d={trunkPath(t, 120)} fill={WOOD.trunkShade} />
          <path d={trunkPath({ ...t, x: t.x - t.w * 0.12, w: t.w * 0.6 }, 120)} fill={WOOD.trunk} />
          {/* a root flare, either side */}
          <path d={`M${t.x - t.w / 2 - 10},${t.base}Q${t.x - t.w / 2},${t.base - 14} ${t.x - t.w / 2 + 4},${t.base - 30}L${t.x - t.w / 2 + 8},${t.base}Z`} fill={WOOD.trunkShade} />
          <path d={`M${t.x + t.w / 2 + 12},${t.base}Q${t.x + t.w / 2},${t.base - 14} ${t.x + t.w / 2 - 4},${t.base - 30}L${t.x + t.w / 2 - 8},${t.base}Z`} fill={WOOD.trunkShade} />
        </g>
      ))}
      {crown.map(([x, y, r], i) => (
        <circle key={`d${i}`} cx={x + r * 0.08} cy={y + r * 0.12} r={r} fill={WOOD.mid} />
      ))}
      {crown.map(([x, y, r], i) => (
        <circle key={`b${i}`} cx={x} cy={y} r={r * 0.84} fill={WOOD.midBody} />
      ))}
      {crown.map(([x, y, r], i) => (
        <circle key={`l${i}`} cx={x - r * 0.28} cy={y - r * 0.3} r={r * 0.44} fill={WOOD.midLight} opacity={0.8} />
      ))}
    </g>
  );
}

/* --------------------------------------------------------- small parts */

/** A fern: five fronds of paired leaflets, rooted at (x, y). */
export function Fern({ x, y, size = 1, flip = false, tone = "#4f6c46", light = "#6b8b5a" }: { x: number; y: number; size?: number; flip?: boolean; tone?: string; light?: string }) {
  const s = size * (flip ? -1 : 1);
  const fronds = [-62, -34, -8, 20, 48];
  return (
    <g transform={`translate(${x} ${y}) scale(${s} ${size})`}>
      {fronds.map((angle, i) => {
        const len = 70 - Math.abs(angle) * 0.35;
        const rad = ((angle - 90) * Math.PI) / 180;
        const ex = Math.cos(rad) * len;
        const ey = Math.sin(rad) * len;
        const leaflets = 7;
        return (
          <g key={i}>
            <path d={`M0,0Q${ex * 0.4},${ey * 0.7} ${ex},${ey}`} stroke={tone} strokeWidth={2} fill="none" strokeLinecap="round" />
            {Array.from({ length: leaflets }, (_, j) => {
              const t = (j + 1) / (leaflets + 1);
              const px = ex * t + (ex * 0.4 - ex * 0.5) * t * (1 - t) * 2;
              const py = ey * t + (ey * 0.7 - ey * 0.5) * t * (1 - t) * 2;
              const l = 13 * (1 - t * 0.6);
              const a = angle - 90;
              return (
                <g key={j}>
                  <ellipse cx={px} cy={py} rx={l} ry={3.2} fill={j % 2 ? light : tone} transform={`rotate(${a + 60} ${px} ${py}) translate(${l * 0.7} 0)`} />
                  <ellipse cx={px} cy={py} rx={l} ry={3.2} fill={tone} transform={`rotate(${a - 60 + 180} ${px} ${py}) translate(${l * 0.7} 0)`} />
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

/** A tuft of grass blades at (x, y). */
export function Tuft({ x, y, size = 1, tone = GROUND.moss, light = GROUND.mossLight }: { x: number; y: number; size?: number; tone?: string; light?: string }) {
  const blades: [number, number][] = [[-9, -16], [-4, -24], [1, -20], [6, -26], [10, -14]];
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {blades.map(([dx, dy], i) => (
        <path key={i} d={`M${dx * 0.4 - 2},0Q${dx * 0.6},${dy * 0.5} ${dx},${dy}Q${dx * 0.6 + 2},${dy * 0.5} ${dx * 0.4 + 2},0Z`} fill={i % 2 ? light : tone} />
      ))}
    </g>
  );
}

/** A rounded stone at (x, y), light from the upper left. */
export function Stone({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <ellipse cx={x + 3} cy={y + 2} rx={w * 0.55} ry={h * 0.22} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <path d={`M${x - w / 2},${y}C${x - w / 2},${y - h * 0.9} ${x + w / 2},${y - h} ${x + w / 2},${y}Z`} fill={STONE.dark} />
      <path d={`M${x - w / 2 + 3},${y - 2}C${x - w / 2 + 3},${y - h * 0.82} ${x + w * 0.2},${y - h * 0.92} ${x + w * 0.18},${y - 2}Z`} fill={STONE.body} />
      <ellipse cx={x - w * 0.16} cy={y - h * 0.62} rx={w * 0.14} ry={h * 0.1} fill={STONE.light} opacity={0.8} />
    </g>
  );
}

/* ----------------------------------------------------------- the stump */

/** The old stump, where the Grove's find is sometimes left (spot "stump", around x 470, base 690). */
function Stump() {
  const x = 470;
  const y = 684;
  return (
    <g>
      <ellipse cx={x + 8} cy={y + 4} rx={66} ry={10} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <path d={`M${x - 52},${y}Q${x - 70},${y + 2} ${x - 76},${y + 8}L${x - 40},${y + 6}Z`} fill={WOOD.trunkShade} />
      <path d={`M${x + 50},${y}Q${x + 72},${y} ${x + 80},${y + 8}L${x + 40},${y + 6}Z`} fill={WOOD.trunkShade} />
      <path d={`M${x - 50},${y + 4}L${x - 44},${y - 44}L${x + 44},${y - 44}L${x + 52},${y + 4}Z`} fill={WOOD.trunkShade} />
      <path d={`M${x - 48},${y + 2}L${x - 42},${y - 44}L${x + 6},${y - 44}L${x + 2},${y + 4}Z`} fill={WOOD.trunk} />
      <ellipse cx={x} cy={y - 44} rx={44} ry={12} fill="#b49572" />
      <ellipse cx={x} cy={y - 44} rx={32} ry={8.5} fill="none" stroke="#9a7c5b" strokeWidth={1.6} />
      <ellipse cx={x} cy={y - 44} rx={18} ry={4.8} fill="none" stroke="#9a7c5b" strokeWidth={1.4} />
      <ellipse cx={x - 2} cy={y - 44} rx={5} ry={1.6} fill="#9a7c5b" />
      {/* moss on its shoulder */}
      <path d={`M${x - 44},${y - 40}C${x - 40},${y - 30} ${x - 26},${y - 32} ${x - 18},${y - 38}C${x - 30},${y - 40} ${x - 38},${y - 42} ${x - 44},${y - 40}Z`} fill={GROUND.moss} />
    </g>
  );
}

/* -------------------------------------------------------------- layers */

export function GroveBackdrop({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden focusable="false">
      <defs>
        <linearGradient id="tj-grove-stream" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={WATER.light} />
          <stop offset="0.5" stopColor={WATER.body} />
          <stop offset="1" stopColor={WATER.deep} />
        </linearGradient>
      </defs>

      {/* the far wood, hazy */}
      {FAR.map(([x, y, r], i) => (
        <circle key={`f${i}`} cx={x} cy={y} r={r} fill={WOOD.far} />
      ))}
      {FAR.filter((_, i) => i % 2 === 0).map(([x, y, r], i) => (
        <circle key={`fl${i}`} cx={x - r * 0.3} cy={y - r * 0.32} r={r * 0.42} fill={WOOD.farLight} />
      ))}
      <rect x={0} y={380} width={W} height={60} fill={WOOD.farBase} />

      {/* the floor, nearer is deeper */}
      <rect x={0} y={420} width={W} height={H - 420} fill={GROUND.far} />
      <path d="M0,516C300,488 600,470 800,468C1000,470 1300,488 1600,516L1600,900L0,900Z" fill={GROUND.mid} />
      <ellipse cx={800} cy={690} rx={500} ry={140} fill={GROUND.clearing} />
      <ellipse cx={780} cy={676} rx={320} ry={84} fill={GROUND.sunlit} />
      <path d="M0,770C260,740 560,770 760,800C960,828 1300,790 1600,752L1600,900L0,900Z" fill={GROUND.near} />

      {/* the stream, from the right: its bank, its water, its light */}
      <path d={STREAM} fill={WATER.bank} transform="translate(-8 6)" />
      <path d={STREAM} fill="url(#tj-grove-stream)" />
      <path
        d="M1600,508C1520,524 1440,566 1380,602C1300,646 1230,688 1214,722C1200,758 1236,800 1290,840C1320,862 1350,884 1376,900"
        stroke={WATER.light}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
        className={hw.flow}
        opacity={0.8}
      />
      <path
        d="M1600,520C1530,540 1460,578 1400,612C1320,654 1246,696 1232,730C1222,760 1256,798 1306,834"
        stroke="#e4f0f0"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
        className={hw.flow}
        style={{ animationDelay: "-3s" }}
        opacity={0.6}
      />
      <Stone x={1170} y={782} w={44} h={22} />
      <Stone x={1262} y={846} w={34} h={16} />
      <Stone x={1352} y={640} w={30} h={14} />

      {/* the path in, from the near edge to the tree */}
      <path d={PATH} fill={EARTH.pathShade} transform="translate(4 3)" />
      <path d={PATH} fill={EARTH.path} />
      <path d="M948,900C936,846 918,790 892,744C874,712 858,692 842,676" stroke={EARTH.pathLight} strokeWidth={8} strokeLinecap="round" fill="none" opacity={0.7} />

      {/* the woods either side, closing the top corners */}
      <Woods trunks={LEFT_TRUNKS} crown={LEFT_CROWN} />
      <Woods trunks={RIGHT_TRUNKS} crown={RIGHT_CROWN} />

      <Stump />
      <Stone x={560} y={716} w={30} h={16} />
      <Stone x={1090} y={668} w={26} h={12} />

      {/* undergrowth at the woods' feet */}
      <Fern x={120} y={660} size={0.9} />
      <Fern x={250} y={620} size={0.7} flip />
      <Fern x={1290} y={610} size={0.75} />
      <Fern x={1530} y={680} size={0.9} flip />
      {[
        [380, 600], [430, 640], [610, 760], [700, 790], [900, 740], [1080, 720], [1120, 640], [340, 720], [200, 780], [1420, 720],
      ].map(([x, y], i) => (
        <Tuft key={i} x={x} y={y} size={0.8 + (i % 3) * 0.15} />
      ))}
    </svg>
  );
}

/**
 * Light through the leaves by day, once there is a crown overhead (from the
 * third stage): soft shafts from inside the leaves down to the clearing,
 * slowly brightening and fading. Gone at night and in the rain. The Grove
 * draws it for its stage (no hooks).
 */
export function GroveShafts({ stage, className }: { stage: HeartwoodStage; className?: string }) {
  if (stage < 3) return null;
  const { crown } = TREE_ANCHORS[stage];
  const top = crown.cy - crown.ry * 0.2;
  const shafts: [number, number, number][] = (
    [
      [crown.cx - crown.rx * 0.55, 64, 0.11],
      [crown.cx - crown.rx * 0.12, 52, 0.09],
      [crown.cx + crown.rx * 0.3, 44, 0.07],
    ] as [number, number, number][]
  ).slice(0, stage === 3 ? 2 : 3);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`${className ?? ""} ${hw.shafts}`} aria-hidden focusable="false">
      <defs>
        <linearGradient id="tj-grove-shaft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6d6" stopOpacity={0} />
          <stop offset="0.3" stopColor="#fff6d6" stopOpacity={0.9} />
          <stop offset="0.8" stopColor="#fff6d6" stopOpacity={0.35} />
          <stop offset="1" stopColor="#fff6d6" stopOpacity={0} />
        </linearGradient>
      </defs>
      {shafts.map(([x, w, opacity], i) => (
        <path
          key={i}
          d={`M${x},${top}L${x + w},${top}L${x + w + 150},740L${x + 120},740Z`}
          fill="url(#tj-grove-shaft)"
          opacity={opacity}
          className={hw.shaft}
          style={{ animationDelay: `${-i * 4.5}s` }}
        />
      ))}
    </svg>
  );
}

/** Ferns and grass at the near corners, in front of everything. */
export function GroveForeground({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden focusable="false">
      <Fern x={40} y={912} size={1.6} tone="#3f5a3a" light="#56744c" />
      <Fern x={190} y={920} size={1.1} flip tone="#3f5a3a" light="#56744c" />
      <Fern x={1560} y={916} size={1.7} flip tone="#3f5a3a" light="#56744c" />
      <Fern x={1420} y={924} size={1.05} tone="#3f5a3a" light="#56744c" />
      {[[300, 904], [360, 910], [640, 906], [1300, 908], [1110, 904]].map(([x, y], i) => (
        <Tuft key={i} x={x} y={y} size={1.4} tone="#4f6c46" light="#628155" />
      ))}
    </svg>
  );
}

/** Moonlight on the stream, after dark (above the night tint). */
export function GroveNightLights({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden focusable="false">
      {[[1300, 652, 30], [1226, 724, 22], [1262, 800, 26], [1470, 566, 26]].map(([x, y, w], i) => (
        <ellipse key={i} cx={x} cy={y} rx={w} ry={2.4} fill="#dfe8fb" opacity={0.55} />
      ))}
    </svg>
  );
}
