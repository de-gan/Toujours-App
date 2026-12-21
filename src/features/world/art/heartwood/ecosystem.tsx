/**
 * What grows around the Heartwood: one drawing for each milestone that
 * changes the clearing (grass, violets, flowers at the roots, moss, a pond
 * and its reeds, a ring of mushrooms, rare blooms, a stone bench, creatures,
 * lanterns along the path, moonflowers, star blossoms, a rose arbour, and
 * at the last the heart of the wood), each at its place in
 * scene/heartwood.ts. Changes to the tree itself are in tree.tsx.
 *
 * `groveFeatures` lists what to draw, ordered by where it stands, so the
 * Grove can put those behind the tree before it and the rest after.
 * `GroveLights` is everything that glows after dark (above the night tint).
 * No hooks: plain drawings of the milestones reached.
 */
import type { CSSProperties, ReactNode } from "react";
import type { HeartwoodMilestoneId, HeartwoodStage } from "../../constants";
import { FEATURE_PLACES, GROVE_SCENE, ROOT_REACH, TREE, TREE_ANCHORS } from "../../scene/heartwood";
import styles from "../world.module.css";
import { Stone, Tuft } from "./backdrop";
import { CROWN_TONES, GLOW, GOLD, GROUND, SHADOW, STONE, WATER } from "./looks";
import { TreeLights, lightAt } from "./tree";
import hw from "./heartwood.module.css";

type Place = { x: number; base: number };
type Draw = (place: Place, stage: HeartwoodStage, has: ReadonlySet<HeartwoodMilestoneId>) => ReactNode;

/* ----------------------------------------------------------- flowers */

function Flower({ x, y, petal, centre = "#efd27c", r = 4 }: { x: number; y: number; petal: string; centre?: string; r?: number }) {
  return (
    <g>
      <path d={`M${x},${y + r * 3}L${x},${y}`} stroke="#5d7d4c" strokeWidth={1.4} />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx={x} cy={y - r * 0.8} rx={r * 0.62} ry={r} fill={petal} transform={`rotate(${a} ${x} ${y})`} />
      ))}
      <circle cx={x} cy={y} r={r * 0.45} fill={centre} />
    </g>
  );
}

function Mushroom({ x, y, s = 1, cap = "#b7533f" }: { x: number; y: number; s?: number; cap?: string }) {
  return (
    <g>
      <ellipse cx={x + 1} cy={y + 1} rx={7 * s} ry={1.8 * s} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <path d={`M${x - 2.6 * s},${y}L${x - 2 * s},${y - 9 * s}L${x + 2 * s},${y - 9 * s}L${x + 2.6 * s},${y}Z`} fill="#efe4cc" />
      <path d={`M${x - 8 * s},${y - 8 * s}C${x - 8 * s},${y - 17 * s} ${x + 8 * s},${y - 17 * s} ${x + 8 * s},${y - 8 * s}Z`} fill={cap} />
      <circle cx={x - 3 * s} cy={y - 12 * s} r={1.3 * s} fill="#f6ecd8" />
      <circle cx={x + 2.5 * s} cy={y - 10.5 * s} r={1 * s} fill="#f6ecd8" />
    </g>
  );
}

/** A five-pointed blossom (star-blossoms). */
function StarBloom({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    return `${Math.round((x + Math.cos(a) * d) * 10) / 10},${Math.round((y + Math.sin(a) * d) * 10) / 10}`;
  });
  return (
    <g>
      <polygon points={points.join(" ")} fill={fill} />
      <circle cx={x} cy={y} r={r * 0.22} fill="#fff6d8" />
    </g>
  );
}

/* ---------------------------------------------------------- creatures */

function Rabbit({ x, y }: { x: number; y: number }) {
  return (
    <g className={hw.rabbit}>
      <ellipse cx={x + 2} cy={y + 1} rx={22} ry={4} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <ellipse cx={x} cy={y - 14} rx={19} ry={14} fill="#a88d72" />
      <ellipse cx={x - 4} cy={y - 18} rx={12} ry={8} fill="#bea489" />
      <circle cx={x + 18} cy={y - 12} r={5} fill="#f3ece0" />
      <circle cx={x - 18} cy={y - 24} r={10} fill="#a88d72" />
      <circle cx={x - 22} cy={y - 26} r={1.6} fill="#2f2620" />
      <circle cx={x - 27} cy={y - 22} r={1.2} fill="#c98c86" />
      <g className={hw.ear}>
        <ellipse cx={x - 16} cy={y - 42} rx={3.6} ry={11} fill="#a88d72" transform={`rotate(-10 ${x - 16} ${y - 42})`} />
        <ellipse cx={x - 16} cy={y - 42} rx={1.6} ry={7} fill="#d6b4a6" transform={`rotate(-10 ${x - 16} ${y - 42})`} />
      </g>
      <ellipse cx={x - 9} cy={y - 40} rx={3.4} ry={10} fill="#99806a" transform={`rotate(12 ${x - 9} ${y - 40})`} />
      <ellipse cx={x - 12} cy={y - 2} rx={6} ry={3} fill="#99806a" />
    </g>
  );
}

function Squirrel({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <ellipse cx={x + 2} cy={y + 1} rx={14} ry={3} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <g className={hw.tail}>
        <path d={`M${x + 6},${y - 4}C${x + 26},${y - 6} ${x + 30},${y - 30} ${x + 18},${y - 40}C${x + 10},${y - 46} ${x + 4},${y - 36} ${x + 12},${y - 30}C${x + 18},${y - 24} ${x + 10},${y - 12} ${x + 2},${y - 10}Z`} fill="#a85f40" />
        <path d={`M${x + 18},${y - 38}C${x + 12},${y - 42} ${x + 8},${y - 36} ${x + 13},${y - 31}`} stroke="#c98761" strokeWidth={3} fill="none" strokeLinecap="round" />
      </g>
      <ellipse cx={x} cy={y - 10} rx={9} ry={11} fill="#b0694a" />
      <ellipse cx={x - 2} cy={y - 8} rx={4.5} ry={6} fill="#e9cdb0" />
      <circle cx={x - 3} cy={y - 24} r={7} fill="#b0694a" />
      <path d={`M${x - 5},${y - 30}L${x - 7},${y - 36}L${x - 1},${y - 31}Z`} fill="#a85f40" />
      <circle cx={x - 6} cy={y - 25} r={1.4} fill="#2f2620" />
      <ellipse cx={x - 7} cy={y - 14} rx={2.4} ry={2} fill="#8a4e35" />
    </g>
  );
}

/** The white stag, come to drink from the stream (it bows its head and looks up). */
function Stag({ x, y }: { x: number; y: number }) {
  const body = "#efebe1";
  const shade = "#cfc8b8";
  return (
    <g className={hw.stag}>
      <ellipse cx={x + 6} cy={y + 2} rx={44} ry={6} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      {/* legs: far pair in shade, near pair in front */}
      <path d={`M${x + 20},${y - 34}L${x + 24},${y}L${x + 28},${y}L${x + 28},${y - 34}Z`} fill={shade} />
      <path d={`M${x - 22},${y - 34}L${x - 20},${y}L${x - 16},${y}L${x - 14},${y - 34}Z`} fill={shade} />
      <ellipse cx={x + 2} cy={y - 46} rx={36} ry={17} fill={body} />
      <ellipse cx={x + 6} cy={y - 40} rx={28} ry={9} fill={shade} opacity={0.6} />
      <path d={`M${x + 12},${y - 36}L${x + 14},${y}L${x + 18},${y}L${x + 20},${y - 36}Z`} fill={body} />
      <path d={`M${x - 30},${y - 38}L${x - 30},${y}L${x - 26},${y}L${x - 22},${y - 38}Z`} fill={body} />
      <circle cx={x + 36} cy={y - 52} r={5} fill="#f8f5ee" />
      {/* the neck and head, which turn from the shoulder */}
      <g className={hw.stagHead}>
        <path d={`M${x - 22},${y - 54}L${x - 40},${y - 82}L${x - 30},${y - 88}L${x - 12},${y - 58}Z`} fill={body} />
        <ellipse cx={x - 42} cy={y - 88} rx={13} ry={8} fill={body} transform={`rotate(-24 ${x - 42} ${y - 88})`} />
        <circle cx={x - 41} cy={y - 91} r={1.6} fill="#3a3430" />
        <circle cx={x - 53} cy={y - 83} r={2} fill="#6f6258" />
        <ellipse cx={x - 32} cy={y - 96} rx={5} ry={2.6} fill={shade} transform={`rotate(-40 ${x - 32} ${y - 96})`} />
        <path
          d={`M${x - 38},${y - 96}C${x - 40},${y - 112} ${x - 30},${y - 120} ${x - 34},${y - 134}M${x - 37},${y - 108}L${x - 46},${y - 118}M${x - 34},${y - 120}L${x - 24},${y - 128}M${x - 34},${y - 96}C${x - 28},${y - 110} ${x - 16},${y - 114} ${x - 14},${y - 128}M${x - 22},${y - 112}L${x - 12},${y - 112}`}
          stroke="#d9cfbd"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </g>
  );
}

/* ----------------------------------------------------------- features */

const spread = (stage: HeartwoodStage) => Math.max(1, ROOT_REACH[stage] / 120);

const DRAW: Partial<Record<HeartwoodMilestoneId, Draw>> = {
  "glowing-stone": ({ x, base }) => (
    <g>
      <Stone x={x} y={base} w={34} h={24} />
      <path d={`M${x - 8},${base - 14}Q${x - 2},${base - 18} ${x + 4},${base - 12}M${x - 2},${base - 8}L${x + 6},${base - 6}`} stroke={GLOW.stone} strokeWidth={1.8} strokeLinecap="round" fill="none" className={hw.breathe} />
    </g>
  ),
  "grass-tufts": ({ x, base }, stage) => {
    const s = spread(stage);
    return (
      <g>
        {[[-150, -8], [-100, 4], [-56, 10], [64, 8], [112, -2], [168, 6], [-200, 14], [214, 16]].map(([dx, dy], i) => (
          <Tuft key={i} x={x + dx * s} y={base + dy} size={0.9 + (i % 3) * 0.12} />
        ))}
      </g>
    );
  },
  "wild-violets": ({ x, base }, stage) => {
    const s = spread(stage);
    return (
      <g>
        {[[-170, 0], [-158, 8], [-142, 2], [120, 6], [134, -2], [150, 8], [-80, 14], [86, 18]].map(([dx, dy], i) => (
          <Flower key={i} x={x + dx * s} y={base + dy - 8} petal={i % 3 ? "#8f75b8" : "#a993cc"} centre="#f1e3a6" r={3.4} />
        ))}
      </g>
    );
  },
  "root-flowers": ({ x, base }, stage) => {
    const reach = ROOT_REACH[stage];
    return (
      <g>
        {[-0.82, -0.5, -0.22, 0.28, 0.56, 0.88].map((t, i) => (
          <Flower key={i} x={x + t * reach} y={base - 4 + (i % 2) * 6} petal={i % 2 ? "#f2e8d2" : "#f0c9d2"} r={3.8} />
        ))}
      </g>
    );
  },
  "first-visitors": ({ x, base }, stage, has) => {
    // The squirrel sits on a root, or on the bench once there is one.
    const bench = has.has("stone-bench") ? FEATURE_PLACES["stone-bench"] : undefined;
    return (
      <g>
        <Rabbit x={x} y={base} />
        {bench ? <Squirrel x={bench.x + 30} y={bench.base - 38} /> : <Squirrel x={TREE.cx + Math.min(ROOT_REACH[stage] * 0.6, 120) + 14} y={TREE.base + 18} />}
      </g>
    );
  },
  "moss-carpet": ({ x, base }, stage) => {
    const reach = ROOT_REACH[stage];
    return (
      <g>
        <ellipse cx={x} cy={base + 8} rx={reach * 0.9 + 30} ry={12 + reach * 0.03} fill={GROUND.moss} opacity={0.85} />
        {[-0.7, -0.3, 0.2, 0.6].map((t, i) => (
          <ellipse key={i} cx={x + t * reach} cy={base + 4 + (i % 2) * 6} rx={18 + reach * 0.06} ry={5} fill={GROUND.mossLight} />
        ))}
      </g>
    );
  },
  "little-pond": ({ x, base }) => (
    <g>
      <ellipse cx={x} cy={base - 18} rx={104} ry={32} fill={WATER.bank} />
      <ellipse cx={x} cy={base - 20} rx={94} ry={26} fill="url(#tj-grove-pond)" />
      <ellipse cx={x - 28} cy={base - 28} rx={34} ry={5} fill={WATER.light} opacity={0.7} />
      <g className={hw.pondRipple} style={{ transformOrigin: `${x + 20}px ${base - 16}px` }}>
        <ellipse cx={x + 20} cy={base - 16} rx={26} ry={6} fill="none" stroke="#e1f0f2" strokeWidth={1.4} />
      </g>
      <ellipse cx={x + 46} cy={base - 22} rx={11} ry={4} fill="#5f8a54" />
      <path d={`M${x + 46},${base - 22}L${x + 56},${base - 24}L${x + 54},${base - 20}Z`} fill="url(#tj-grove-pond)" />
    </g>
  ),
  "mushroom-ring": ({ x, base }) => (
    <g>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 8;
        return { x: x + Math.cos(a) * 48, y: base - 10 + Math.sin(a) * 12, s: 0.7 + ((i * 5) % 4) * 0.12 };
      })
        .sort((a, b) => a.y - b.y)
        .map((m, i) => (
          <Mushroom key={i} x={m.x} y={m.y} s={m.s} cap={i % 3 ? "#b7533f" : "#c9875a"} />
        ))}
    </g>
  ),
  "reed-bank": ({ x, base }) => (
    <g>
      {[-104, -92, -80, 78, 90, 102, -40, 30].map((dx, i) => {
        const y = base - (Math.abs(dx) > 60 ? 18 : 44);
        const h = 40 + (i % 3) * 12;
        return (
          <g key={i}>
            <path d={`M${x + dx},${y}Q${x + dx - 2},${y - h / 2} ${x + dx + (i % 2 ? 4 : -4)},${y - h}`} stroke={i % 2 ? "#6f8f52" : "#5d7a45"} strokeWidth={2.4} fill="none" strokeLinecap="round" />
            {i % 2 === 0 ? <rect x={x + dx - 3.4 + (i % 2 ? 4 : -4)} y={y - h - 2} width={6.8} height={14} rx={3.4} fill="#7a5a3c" /> : null}
          </g>
        );
      })}
    </g>
  ),
  "rare-blooms": ({ x, base }, stage) => {
    const s = spread(stage);
    return (
      <g>
        {[[-190, 0], [-176, 10], [200, 4], [214, 14], [-120, 18]].map(([dx, dy], i) => {
          const fx = x + dx * s;
          const fy = base + dy;
          return (
            <g key={i}>
              <path d={`M${fx},${fy}Q${fx - 3},${fy - 18} ${fx + 1},${fy - 34}`} stroke="#4f7046" strokeWidth={1.8} fill="none" />
              <ellipse cx={fx - 6} cy={fy - 14} rx={6} ry={2.6} fill="#5f8a54" transform={`rotate(-30 ${fx - 6} ${fy - 14})`} />
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <ellipse key={a} cx={fx + 1} cy={fy - 40} rx={2.6} ry={6} fill={i % 2 ? "#cfe0f6" : "#e8f1fb"} transform={`rotate(${a} ${fx + 1} ${fy - 34})`} />
              ))}
              <circle cx={fx + 1} cy={fy - 34} r={2.2} fill="#f7e9a8" />
            </g>
          );
        })}
      </g>
    );
  },
  "stone-bench": ({ x, base }) => (
    <g>
      <ellipse cx={x + 6} cy={base + 2} rx={60} ry={7} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <rect x={x - 40} y={base - 24} width={14} height={24} fill={STONE.dark} />
      <rect x={x + 26} y={base - 24} width={14} height={24} fill={STONE.dark} />
      <rect x={x - 38} y={base - 24} width={8} height={22} fill={STONE.body} />
      <path d={`M${x - 52},${base - 24}L${x + 52},${base - 24}L${x + 48},${base - 36}L${x - 48},${base - 36}Z`} fill={STONE.body} />
      <path d={`M${x - 48},${base - 36}L${x + 48},${base - 36}L${x + 44},${base - 39}L${x - 44},${base - 39}Z`} fill={STONE.light} />
      <path d={`M${x - 52},${base - 24}L${x + 52},${base - 24}L${x + 52},${base - 21}L${x - 52},${base - 21}Z`} fill={STONE.dark} />
      <path d={`M${x - 46},${base - 30}C${x - 40},${base - 34} ${x - 30},${base - 34} ${x - 26},${base - 31}`} stroke={GROUND.moss} strokeWidth={3} strokeLinecap="round" fill="none" />
    </g>
  ),
  "rare-visitors": ({ x, base }) => <Stag x={x} y={base} />,
  "heart-of-the-wood": ({ x, base }) => {
    // A heart of small white flowers, lying on the ground in front of the tree.
    const points = Array.from({ length: 16 }, (_, i) => {
      const t = (Math.PI * 2 * i) / 16;
      const hx = 16 * Math.sin(t) ** 3;
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      return [x + hx * 3.2, base - 14 - hy * 1.3] as const;
    });
    return (
      <g>
        <ellipse cx={x} cy={base - 12} rx={60} ry={18} fill={GROUND.mossLight} opacity={0.7} />
        {points.map(([px, py], i) => (
          <Flower key={i} x={px} y={py} petal={i % 2 ? "#fbf6ea" : "#f3e7f0"} centre={GOLD.glint} r={3.2} />
        ))}
      </g>
    );
  },
  "cottage-lanterns": () => (
    <g>
      {[[880, 876], [860, 790], [830, 724]].map(([x, y], i) => (
        <PostLantern key={i} x={x} y={y} s={1 - i * 0.14} />
      ))}
    </g>
  ),
  moonflowers: ({ x, base }) => (
    <g>
      {[[-70, 0], [-52, 8], [58, 4], [74, 10], [-10, 14]].map(([dx, dy], i) => {
        const fx = x + dx;
        const fy = base + dy;
        return (
          <g key={i}>
            <path d={`M${fx},${fy}Q${fx + 2},${fy - 12} ${fx},${fy - 22}`} stroke="#5d7d4c" strokeWidth={1.6} fill="none" />
            <ellipse cx={fx - 6} cy={fy - 8} rx={6} ry={2.4} fill="#5f8a54" transform={`rotate(-24 ${fx - 6} ${fy - 8})`} />
            {/* a closed bud by day; open by night (above the tint, in GroveLights) */}
            <ellipse cx={fx} cy={fy - 27} rx={3.2} ry={6} fill="#e9e7f2" />
          </g>
        );
      })}
    </g>
  ),
  "star-blossoms": ({ x, base }) => (
    <g>
      <ellipse cx={x} cy={base - 14} rx={44} ry={18} fill={CROWN_TONES.grown.body} />
      <ellipse cx={x - 12} cy={base - 22} rx={22} ry={10} fill={CROWN_TONES.grown.light} />
      <ellipse cx={x + 36} cy={base - 8} rx={22} ry={11} fill={CROWN_TONES.grown.dark} />
      {[[-24, -22, 6], [-4, -30, 7], [16, -20, 5.5], [34, -12, 5], [-34, -8, 5], [6, -10, 6]].map(([dx, dy, r], i) => (
        <StarBloom key={i} x={x + dx} y={base + dy} r={r} fill={i % 2 ? "#f3dd8f" : "#f7ecc4"} />
      ))}
    </g>
  ),
  "rose-arbour": ({ x, base }) => (
    <g>
      <ellipse cx={x + 6} cy={base + 2} rx={60} ry={6} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <path d={`M${x - 44},${base}L${x - 44},${base - 80}C${x - 44},${base - 132} ${x + 44},${base - 132} ${x + 44},${base - 80}L${x + 44},${base}`} stroke="#7d6247" strokeWidth={7} fill="none" />
      <path d={`M${x - 46},${base}L${x - 46},${base - 80}C${x - 46},${base - 126} ${x - 4},${base - 132} ${x + 10},${base - 126}`} stroke="#977a5a" strokeWidth={2.4} fill="none" />
      {[
        [-44, -30, 14], [-44, -64, 13], [-38, -98, 13], [-16, -118, 13], [14, -120, 13], [36, -104, 13], [44, -70, 13], [44, -34, 13],
      ].map(([dx, dy, r], i) => (
        <g key={i}>
          <circle cx={x + dx} cy={base + dy} r={r} fill={CROWN_TONES.grown.body} />
          <circle cx={x + dx - 3} cy={base + dy - 3} r={r * 0.5} fill={CROWN_TONES.grown.light} />
          <circle cx={x + dx + 4} cy={base + dy + 2} r={4.2} fill={i % 2 ? "#c9566a" : "#e8a6b8"} />
          <circle cx={x + dx + 3.4} cy={base + dy + 1.4} r={1.8} fill={i % 2 ? "#a33f53" : "#d48799"} />
        </g>
      ))}
    </g>
  ),
};

function PostLantern({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={3} cy={1} rx={10} ry={2.4} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <rect x={-2} y={-46} width={4} height={46} fill="#4a4038" />
      <path d={`M-7,-62L7,-62L8,-48L-8,-48Z`} fill="#f4dca2" />
      <path d={`M-9,-64L9,-64L5,-70L-5,-70Z`} fill="#4a4038" />
      <rect x={-9} y={-48} width={18} height={3} fill="#4a4038" />
    </g>
  );
}

/** Where cottage-lanterns' lamps glow (their tops). */
const POST_LAMPS: [number, number, number][] = [[880, 876 - 55, 1], [860, 790 - 47, 0.86], [830, 724 - 40, 0.72]];

/** What to draw around the tree, in order of where it stands (back first). */
export function groveFeatures(has: ReadonlySet<HeartwoodMilestoneId>, stage: HeartwoodStage) {
  return (Object.keys(DRAW) as HeartwoodMilestoneId[])
    .filter((id) => has.has(id) && FEATURE_PLACES[id])
    .map((id) => {
      const place = FEATURE_PLACES[id]!;
      return { id, base: place.base, node: DRAW[id]!(place, stage, has) };
    })
    .sort((a, b) => a.base - b.base);
}

/* ------------------------------------------------------ small motions */

/** Today's lights on the bark: a warm mote for each, by day too. */
export function LightMotes({ stage, count }: { stage: HeartwoodStage; count: number }) {
  return (
    <g>
      {Array.from({ length: Math.min(count, 2) }, (_, i) => {
        const [x, y] = lightAt(stage, i);
        return (
          <g key={i} className={hw.mote} style={{ animationDelay: `${-i * 2.1}s` }}>
            <circle cx={x} cy={y} r={9} fill={GLOW.light} opacity={0.35} />
            <circle cx={x} cy={y} r={4} fill="#fff3cf" />
          </g>
        );
      })}
    </g>
  );
}

/** Three leaves falling from the crown now and then (none in the rain). */
export function FallingLeaves({ stage }: { stage: HeartwoodStage }) {
  const { crown } = TREE_ANCHORS[stage];
  const tone = stage === 5 ? GOLD.warm : stage >= 4 ? CROWN_TONES.grown.light : CROWN_TONES.young.light;
  const from: [number, number][] = [
    [crown.cx - crown.rx * 0.5, crown.cy + crown.ry * 0.6],
    [crown.cx + crown.rx * 0.35, crown.cy + crown.ry * 0.7],
    [crown.cx + crown.rx * 0.05, crown.cy + crown.ry * 0.8],
  ];
  return (
    <g>
      {from.map(([x, y], i) => (
        <path
          key={i}
          d={`M${x},${y}c3,-5 9,-5 10,0c-1,5 -7,5 -10,0z`}
          fill={i === 1 ? GOLD.glint : tone}
          className={hw.leaf}
          style={{ "--fall": `${17 + i * 5}s`, "--delay": `${-i * 7 - 3}s`, "--drop": `${Math.max(40, TREE.base + 40 - y)}px` } as CSSProperties}
        />
      ))}
    </g>
  );
}

const pct = (value: number, of: number) => `${(value / of) * 100}%`;

/** Fireflies at night: a few always; with the fireflies milestone, a dozen in the branches. */
export function GroveFireflies({ stage, many }: { stage: HeartwoodStage; many: boolean }) {
  const { crown } = TREE_ANCHORS[stage];
  const few: [number, number][] = [[560, 640], [1100, 610], [690, 560]];
  const lots: [number, number][] = many
    ? Array.from({ length: 8 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 8 + 0.3;
        return [crown.cx + Math.cos(a) * crown.rx * 0.8, crown.cy + crown.ry * 0.4 + Math.sin(a) * crown.ry * 0.6] as [number, number];
      })
    : [];
  return (
    <div className={styles.nightOnly}>
      {[...few, ...lots].map(([x, y], i) => (
        <span
          key={i}
          className={styles.firefly}
          style={{ left: pct(x, GROVE_SCENE.width), top: pct(y, GROVE_SCENE.height), "--delay": `${-((i * 7) % 11)}s`, "--path": `${10 + (i % 4)}s` } as CSSProperties}
        />
      ))}
    </div>
  );
}

function ButterflyArt({ hue }: { hue: string }) {
  return (
    <svg viewBox="-10 -10 20 20" className="size-full overflow-visible" aria-hidden focusable="false">
      <g className={styles.wings}>
        <path d="M0,0C-6,-9 -11,-6 -9,-1C-8,2 -3,2 0,0ZM0,0C6,-9 11,-6 9,-1C8,2 3,2 0,0Z" fill={hue} />
        <path d="M0,1C-5,3 -7,8 -4,8C-2,8 -1,4 0,1ZM0,1C5,3 7,8 4,8C2,8 1,4 0,1Z" fill={hue} opacity={0.8} />
      </g>
      <rect x={-0.7} y={-4} width={1.4} height={9} rx={0.7} fill="#3b3330" />
    </svg>
  );
}

/** Two butterflies over the flowers by day, once flowers grow at the roots. */
export function GroveButterflies() {
  return (
    <>
      <span className={styles.butterfly} style={{ left: pct(640, 1600), top: pct(600, 900), "--path": "40s", "--delay": "-8s" } as CSSProperties}>
        <ButterflyArt hue="#f2e6c8" />
      </span>
      <span className={styles.butterfly} style={{ left: pct(900, 1600), top: pct(640, 900), "--path": "34s", "--delay": "-20s" } as CSSProperties}>
        <ButterflyArt hue="#cdb4e2" />
      </span>
    </>
  );
}

/* ------------------------------------------------------------- lights */

/** Everything in the Grove that glows after dark, above the night tint. */
export function GroveLights({ stage, has, lights }: { stage: HeartwoodStage; has: ReadonlySet<HeartwoodMilestoneId>; lights: number }) {
  const at = (id: HeartwoodMilestoneId) => (has.has(id) ? FEATURE_PLACES[id] : undefined);
  const stone = at("glowing-stone");
  const ring = at("mushroom-ring");
  const blooms = at("rare-blooms");
  const moon = at("moonflowers");
  const heart = at("heart-of-the-wood");
  const s = spread(stage);
  return (
    <svg viewBox={`0 0 ${GROVE_SCENE.width} ${GROVE_SCENE.height}`} className={`${styles.fill} ${styles.glow}`} aria-hidden focusable="false">
      <defs>
        <radialGradient id="tj-grove-lamp">
          <stop offset="0" stopColor="#ffd88a" stopOpacity={0.75} />
          <stop offset="0.35" stopColor="#ffc96a" stopOpacity={0.3} />
          <stop offset="1" stopColor="#ffc96a" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="tj-grove-glow">
          <stop offset="0" stopColor={GLOW.stone} stopOpacity={0.8} />
          <stop offset="1" stopColor={GLOW.stone} stopOpacity={0} />
        </radialGradient>
        <radialGradient id="tj-grove-crown">
          <stop offset="0" stopColor={GOLD.glint} stopOpacity={0.45} />
          <stop offset="1" stopColor={GOLD.glint} stopOpacity={0} />
        </radialGradient>
        <radialGradient id="tj-grove-bloom">
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.6} />
          <stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </radialGradient>
      </defs>
      {stone ? (
        <g className={hw.breathe}>
          <circle cx={stone.x} cy={stone.base - 12} r={54} fill="url(#tj-grove-glow)" />
        </g>
      ) : null}
      {ring
        ? Array.from({ length: 8 }, (_, i) => {
            const a = (Math.PI * 2 * i) / 8;
            return <circle key={i} cx={ring.x + Math.cos(a) * 48} cy={ring.base - 20 + Math.sin(a) * 12} r={12} fill="url(#tj-grove-glow)" />;
          })
        : null}
      {blooms
        ? [[-190, 0], [-176, 10], [200, 4], [214, 14], [-120, 18]].map(([dx, dy], i) => (
            <circle key={i} cx={blooms.x + dx * s + 1} cy={blooms.base + dy - 36} r={22} fill="url(#tj-grove-bloom)" />
          ))
        : null}
      {moon
        ? [[-70, 0], [-52, 8], [58, 4], [74, 10], [-10, 14]].map(([dx, dy], i) => {
            const fx = moon.x + dx;
            const fy = moon.base + dy - 27;
            return (
              <g key={i}>
                <circle cx={fx} cy={fy} r={18} fill="url(#tj-grove-bloom)" />
                {[0, 72, 144, 216, 288].map((a) => (
                  <ellipse key={a} cx={fx} cy={fy - 5} rx={3.4} ry={6} fill="#f4f2fb" transform={`rotate(${a} ${fx} ${fy})`} />
                ))}
                <circle cx={fx} cy={fy} r={1.8} fill="#e6e0a8" />
              </g>
            );
          })
        : null}
      {heart ? (
        <g>
          <ellipse cx={heart.x} cy={heart.base - 14} rx={80} ry={30} fill="url(#tj-grove-bloom)" />
          {[-30, 0, 26].map((dx, i) => (
            <circle key={i} cx={heart.x + dx} cy={heart.base - 20} r={2.4} fill="#fff6d8" className={hw.rise} style={{ "--delay": `${-i * 3}s` } as CSSProperties} />
          ))}
        </g>
      ) : null}
      {has.has("cottage-lanterns") ? POST_LAMPS.map(([x, y, sc], i) => <circle key={i} cx={x} cy={y} r={44 * sc} fill="url(#tj-grove-lamp)" />) : null}
      <TreeLights stage={stage} has={has} lights={lights} />
    </svg>
  );
}

