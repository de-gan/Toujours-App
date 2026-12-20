/**
 * The plants, drawn in SVG. Nine forms (tulip, rose, lotus, lavender,
 * daisy, sunflower, hydrangea, camellia, cherry tree), each with its own
 * stages (seedling, growing, in bloom, and for some, in full glory);
 * species of one form differ by their flowers' colours (looks.ts).
 *
 * Each plant draws in its slot's box with the foot at (0, 0) and y going
 * up as negative: a bed slot is 76 × 130, the pond 90 × 90, the orchard
 * 120 × 250. Shapes are fixed (no randomness), so the server and the
 * browser draw the same plant. Light comes from the upper left.
 */
import type { CSSProperties, ReactNode } from "react";
import type { SpeciesId } from "../constants";
import { LEAF, PLANT_LOOKS, type Petal, type PlantForm } from "./looks";

export const FORM_BOX: Record<PlantForm, { width: number; height: number }> = {
  tulip: { width: 76, height: 130 },
  rose: { width: 76, height: 130 },
  lavender: { width: 76, height: 130 },
  daisy: { width: 76, height: 130 },
  sunflower: { width: 76, height: 130 },
  hydrangea: { width: 76, height: 130 },
  lotus: { width: 90, height: 90 },
  camellia: { width: 120, height: 250 },
  cherry: { width: 120, height: 250 },
};

/**
 * How high each form's drawing reaches above its base at each stage
 * (seedling, growing, in bloom, in full glory), in its box's units:
 * measured from the drawings with getBBox. Cues such as the thirst drop sit
 * on top of the plant rather than at the top of its box, which for a
 * seedling or a camellia is far above it. Re-measure when a form changes.
 */
const FORM_REACH: Record<PlantForm, readonly [number, number, number, number]> = {
  tulip: [38, 60, 101, 99],
  rose: [38, 50, 71, 76],
  lavender: [38, 47, 75, 75],
  daisy: [38, 32, 65, 65],
  sunflower: [38, 81, 133, 133],
  hydrangea: [38, 42, 67, 67],
  lotus: [18, 48, 42, 42],
  camellia: [31, 73, 118, 118],
  cherry: [51, 134, 226, 226],
};

/** Where a plant's drawing begins, as a share of its box from the top (0 is the top of the box). */
export function plantTop(species: SpeciesId, stage: number): number {
  const form = PLANT_LOOKS[species].form;
  const reach = FORM_REACH[form][Math.min(Math.max(stage, 0), 3)];
  return Math.max(0, 1 - reach / FORM_BOX[form].height);
}

const n1 = (v: number) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------ primitives */

/** A leaf from (x, y), pointing at `angle` degrees from upright. */
function Leaf({ x, y, length, width, angle, fill = LEAF.body, rib = true }: {
  x: number; y: number; length: number; width: number; angle: number; fill?: string; rib?: boolean;
}) {
  const w = width / 2;
  const l = length;
  return (
    <g transform={`translate(${n1(x)} ${n1(y)}) rotate(${angle})`}>
      <path
        d={`M0,0C${n1(w)},${n1(-l * 0.3)} ${n1(w * 0.8)},${n1(-l * 0.75)} 0,${n1(-l)}C${n1(-w * 0.8)},${n1(-l * 0.75)} ${n1(-w)},${n1(-l * 0.3)} 0,0Z`}
        fill={fill}
      />
      {rib ? <path d={`M0,-1L0,${n1(-l * 0.85)}`} stroke={LEAF.light} strokeOpacity={0.5} strokeWidth={0.8} /> : null}
    </g>
  );
}

function Stem({ x0, y0, x1, y1, bend = 0, width = 1.8, color = LEAF.stem }: {
  x0: number; y0: number; x1: number; y1: number; bend?: number; width?: number; color?: string;
}) {
  const mx = (x0 + x1) / 2 + bend;
  const my = (y0 + y1) / 2;
  return (
    <path d={`M${n1(x0)},${n1(y0)}Q${n1(mx)},${n1(my)} ${n1(x1)},${n1(y1)}`} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" />
  );
}

function Shadow({ rx, ry = 4 }: { rx: number; ry?: number }) {
  return <ellipse cx={0} cy={-1} rx={rx} ry={ry} fill="#2c3a23" opacity={0.22} />;
}

/** The first two leaves: every bed plant starts like this. */
function Sprout({ height = 16, tint = LEAF.body }: { height?: number; tint?: string }) {
  return (
    <g transform="scale(1.4)">
      <path d="M-13,0C-9,-5 9,-5 13,0Z" fill="#6e5038" opacity={0.55} />
      <Shadow rx={10} ry={3} />
      <Stem x0={0} y0={0} x1={0} y1={-height} />
      <Leaf x={0} y={-height + 2} length={11} width={7} angle={-58} fill={tint} rib={false} />
      <Leaf x={0} y={-height + 2} length={10} width={6.5} angle={52} fill={LEAF.light} rib={false} />
      <ellipse cx={0} cy={-1} rx={7} ry={2} fill="#6e5038" opacity={0.45} />
    </g>
  );
}

/** A little garden stake beside a seedling, painted the colour it will bloom. */
function Marker({ p }: { p: Petal }) {
  return (
    <g transform="translate(19 0) rotate(6)">
      <rect x={-1.2} y={-30} width={2.4} height={30} rx={1} fill="#9a7552" />
      <rect x={-6} y={-38} width={12} height={10} rx={2} fill="#efe4cc" stroke="#9a7552" strokeWidth={1} />
      <circle cx={0} cy={-33} r={3} fill={p.body} />
    </g>
  );
}

const MARKED_FORMS = new Set(["tulip", "rose", "lavender", "daisy", "sunflower", "hydrangea"]);

/* ----------------------------------------------------------------- tulip */

function TulipHead({ x, y, p, open = 1 }: { x: number; y: number; p: Petal; open?: number }) {
  const spread = 8 * open;
  return (
    <g transform={`translate(${n1(x)} ${n1(y)})`}>
      <path d={`M${-spread},0C${-spread - 1},-8 -7,-15 -4,-17.5L0,-13L4,-17.5C7,-15 ${spread + 1},-8 ${spread},0C4,3.4 -4,3.4 ${-spread},0Z`} fill={p.body} />
      <path d={`M0,-13L4,-17.5C7,-15 ${spread + 1},-8 ${spread},0C5,2.6 2,3.2 0,3.2Z`} fill={p.shade} />
      <path d="M-4.5,1.8C-6,-6 -3.4,-12.5 0,-14.5C1.4,-9 1.4,-3 0,2.8Z" fill={p.light} opacity={0.75} />
    </g>
  );
}

function TulipBud({ x, y, p }: { x: number; y: number; p: Petal }) {
  return (
    <g transform={`translate(${n1(x)} ${n1(y)})`}>
      <ellipse cx={0} cy={-6.5} rx={3.6} ry={7.5} fill={p.body} />
      <path d="M0,-14C2.6,-11 3.4,-5 2.6,0.6C1.4,1 0.6,1 0,1Z" fill={p.shade} />
      <path d="M-3.6,-4C-3.2,-1 -1,1 0,1L0,-6Z" fill={LEAF.light} opacity={0.8} />
    </g>
  );
}

function Tulip({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) return <Sprout height={13} />;
  if (stage === 1) {
    return (
      <g>
        <Shadow rx={16} />
        <Leaf x={-2} y={0} length={40} width={11} angle={-20} fill={LEAF.dark} />
        <Leaf x={2} y={0} length={36} width={10} angle={24} />
        <Stem x0={-1} y0={0} x1={-5} y1={-46} bend={-2} />
        <Stem x0={1} y0={0} x1={6} y1={-38} bend={2} />
        <TulipBud x={-5} y={-46} p={p} />
        <TulipBud x={6} y={-38} p={p} />
      </g>
    );
  }
  const heads: [number, number, number][] =
    stage >= 3
      ? [[-15, -64, -6], [-5, -82, -2], [7, -76, 3], [16, -60, 7], [1, -56, 0]]
      : [[-12, -68, -5], [1, -84, 0], [13, -72, 5]];
  return (
    <g>
      <Shadow rx={22} />
      <Leaf x={-3} y={0} length={52} width={14} angle={-26} fill={LEAF.dark} />
      <Leaf x={3} y={0} length={48} width={13} angle={28} />
      <Leaf x={0} y={0} length={40} width={11} angle={-4} fill={LEAF.light} />
      {heads.map(([x, y, b], i) => (
        <Stem key={`s${i}`} x0={b / 3} y0={0} x1={x} y1={y + 1} bend={b} />
      ))}
      {heads.map(([x, y], i) => (
        <TulipHead key={`h${i}`} x={x} y={y} p={p} />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------------ rose */

function RoseBloom({ x, y, r, p }: { x: number; y: number; r: number; p: Petal }) {
  return (
    <g transform={`translate(${n1(x)} ${n1(y)})`}>
      <circle r={r} fill={p.body} />
      <path d={`M${n1(r * 0.15)},${n1(-r)}A${r},${r} 0 0 1 ${n1(r * 0.6)},${n1(r * 0.8)}A${r},${r} 0 0 1 ${n1(-r * 0.7)},${n1(r * 0.72)}A${n1(r * 0.8)},${n1(r * 0.8)} 0 0 0 ${n1(r * 0.15)},${n1(-r)}Z`} fill={p.shade} opacity={0.55} />
      <path d={`M${n1(-r * 0.62)},${n1(r * 0.08)}Q0,${n1(-r * 0.82)} ${n1(r * 0.58)},${n1(r * 0.02)}`} stroke={p.shade} strokeWidth={n1(r * 0.17)} fill="none" strokeLinecap="round" />
      <path d={`M${n1(-r * 0.32)},${n1(r * 0.38)}Q${n1(r * 0.1)},${n1(-r * 0.3)} ${n1(r * 0.46)},${n1(r * 0.34)}`} stroke={p.shade} strokeWidth={n1(r * 0.14)} fill="none" strokeLinecap="round" />
      <path d={`M${n1(-r * 0.12)},${n1(-r * 0.02)}q${n1(r * 0.14)},${n1(-r * 0.26)} ${n1(r * 0.28)},0`} stroke={p.shade} strokeWidth={n1(r * 0.12)} fill="none" strokeLinecap="round" />
      <path d={`M${n1(-r * 0.86)},${n1(-r * 0.2)}A${r},${r} 0 0 1 ${n1(-r * 0.1)},${n1(-r * 0.95)}`} stroke={p.light} strokeWidth={n1(r * 0.2)} fill="none" strokeLinecap="round" opacity={0.8} />
    </g>
  );
}

const ROSE_LEAVES: [number, number, number, number][] = [
  [-16, -18, -62, 15], [16, -20, 60, 15], [-10, -34, -36, 14], [11, -36, 40, 14], [-2, -44, -8, 13],
  [-20, -36, -80, 12], [20, -38, 78, 12], [-6, -22, -20, 12], [7, -26, 24, 12],
];

function RoseBush({ size }: { size: number }) {
  return (
    <g transform={`scale(${size})`}>
      <Stem x0={0} y0={0} x1={-10} y1={-40} bend={-3} color={LEAF.dark} width={2.2} />
      <Stem x0={0} y0={0} x1={10} y1={-42} bend={3} color={LEAF.dark} width={2.2} />
      <Stem x0={0} y0={0} x1={0} y1={-50} color={LEAF.dark} width={2.2} />
      {ROSE_LEAVES.map(([x, y, a, l], i) => (
        <Leaf key={i} x={x / 1.4} y={y} length={l} width={l * 0.62} angle={a} fill={i % 3 === 0 ? LEAF.dark : i % 3 === 1 ? LEAF.body : LEAF.light} />
      ))}
    </g>
  );
}

function Rose({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) return <Sprout height={12} tint={LEAF.dark} />;
  if (stage === 1) {
    return (
      <g>
        <Shadow rx={15} />
        <RoseBush size={0.72} />
        <TulipBud x={-7} y={-36} p={p} />
        <TulipBud x={8} y={-33} p={p} />
      </g>
    );
  }
  const blooms: [number, number, number][] =
    stage >= 3
      ? [[-15, -50, 8.5], [0, -66, 10], [15, -52, 8.5], [-7, -36, 7.5], [9, -34, 7], [-21, -30, 6]]
      : [[-11, -48, 8.5], [3, -62, 9.5], [14, -42, 8]];
  return (
    <g>
      <Shadow rx={22} />
      <RoseBush size={stage >= 3 ? 1.2 : 1} />
      {blooms.map(([x, y, r], i) => (
        <RoseBloom key={i} x={x} y={y} r={r} p={p} />
      ))}
      {stage >= 3 ? (
        <g fill={p.body}>
          <ellipse cx={-24} cy={-3} rx={2.4} ry={1.3} transform="rotate(-20 -24 -3)" />
          <ellipse cx={20} cy={-2} rx={2.2} ry={1.2} transform="rotate(25 20 -2)" />
        </g>
      ) : null}
    </g>
  );
}

/* ----------------------------------------------------------------- lotus */

function Pad({ x, y, rx, fill = LEAF.body, notch = 0 }: { x: number; y: number; rx: number; fill?: string; notch?: number }) {
  const ry = rx * 0.32;
  return (
    <g transform={`translate(${n1(x)} ${n1(y)}) rotate(${notch})`}>
      <ellipse cx={0} cy={1.2} rx={rx} ry={ry} fill="#2f5560" opacity={0.25} />
      <path d={`M0,0L${n1(rx * 0.95)},${n1(-ry * 0.35)}A${rx},${n1(ry)} 0 1 1 ${n1(rx * 0.95)},${n1(ry * 0.35)}Z`} fill={fill} />
      <path d={`M${n1(-rx * 0.7)},${n1(-ry * 0.3)}A${rx},${n1(ry)} 0 0 1 ${n1(rx * 0.2)},${n1(-ry * 0.95)}`} stroke={LEAF.light} strokeWidth={1.4} fill="none" opacity={0.7} />
    </g>
  );
}

function LotusFlower({ x, y, s, p }: { x: number; y: number; s: number; p: Petal }) {
  const petalPath = (len: number, w: number) => `M0,0C${w},${-len * 0.35} ${w * 0.6},${-len * 0.8} 0,${-len}C${-w * 0.6},${-len * 0.8} ${-w},${-len * 0.35} 0,0Z`;
  return (
    <g transform={`translate(${n1(x)} ${n1(y)}) scale(${s})`}>
      {[-64, -34, 34, 64].map((a) => (
        <path key={a} d={petalPath(20, 8)} fill={p.shade} transform={`rotate(${a})`} />
      ))}
      <path d={petalPath(24, 9)} fill={p.body} />
      {[-30, 30].map((a) => (
        <path key={a} d={petalPath(19, 8.5)} fill={p.body} transform={`rotate(${a})`} />
      ))}
      {[-12, 12].map((a) => (
        <path key={a} d={petalPath(15, 7)} fill={p.light} transform={`rotate(${a})`} />
      ))}
      <ellipse cx={0} cy={-3} rx={4} ry={2.2} fill="#e8be4a" />
      <ellipse cx={0} cy={0.5} rx={12} ry={2.4} fill={p.shade} opacity={0.45} />
    </g>
  );
}

function Lotus({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) {
    return (
      <g>
        <Pad x={-2} y={-12} rx={13} />
        <path d="M6,-12C8,-18 12,-20 14,-17C11,-17 9,-15 8,-12Z" fill={LEAF.light} />
      </g>
    );
  }
  if (stage === 1) {
    return (
      <g>
        <Pad x={-12} y={-12} rx={16} fill={LEAF.dark} notch={10} />
        <Pad x={14} y={-16} rx={13} notch={-20} />
        <Stem x0={2} y0={-14} x1={3} y1={-30} />
        <g transform="translate(3 -30)">
          <path d="M0,0C5,-4 5,-12 0,-18C-5,-12 -5,-4 0,0Z" fill={p.body} />
          <path d="M0,0C5,-4 5,-12 0,-18C1.6,-11 1.6,-5 0,0Z" fill={p.shade} />
        </g>
      </g>
    );
  }
  return (
    <g>
      <Pad x={-18} y={-12} rx={17} fill={LEAF.dark} notch={12} />
      <Pad x={20} y={-15} rx={14} notch={-24} />
      <Pad x={2} y={-8} rx={12} fill={LEAF.light} notch={180} />
      <LotusFlower x={0} y={-18} s={1} p={p} />
      {stage >= 3 ? <LotusFlower x={-24} y={-16} s={0.62} p={p} /> : null}
    </g>
  );
}

/* -------------------------------------------------------------- lavender */

function Spike({ x, h, lean, p, florets }: { x: number; h: number; lean: number; p: Petal; florets: number }) {
  const tipX = x + lean;
  return (
    <g>
      <Stem x0={x * 0.3} y0={0} x1={tipX} y1={-h} bend={lean / 2} width={1.3} color="#7a8f69" />
      {Array.from({ length: florets }, (_, i) => {
        const t = i / florets;
        const fx = tipX - lean * t * 0.25 + (i % 2 ? 1.4 : -1.4);
        const fy = -h + 2 + i * 4.2;
        return <ellipse key={i} cx={n1(fx)} cy={n1(fy)} rx={2.5} ry={3.1} fill={i % 3 === 0 ? p.light : i % 3 === 1 ? p.body : p.shade} />;
      })}
    </g>
  );
}

const LAVENDER_SPIKES: [number, number, number][] = [
  [-16, 54, -9], [-9, 66, -5], [-3, 74, -1], [3, 70, 2], [9, 64, 6], [15, 52, 9], [0, 60, 0],
];

function Lavender({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) return <Sprout height={10} tint="#7f9a77" />;
  const grown = stage >= 2;
  const spikes = grown ? LAVENDER_SPIKES : LAVENDER_SPIKES.filter((_, i) => i % 2 === 0);
  return (
    <g>
      <Shadow rx={20} />
      {[-40, -26, -12, 0, 12, 26, 40].map((a, i) => (
        <Leaf key={a} x={0} y={0} length={grown ? 24 : 18} width={4} angle={a} fill={i % 2 ? "#8aa184" : "#71876b"} rib={false} />
      ))}
      {spikes.map(([x, h, lean], i) => (
        <Spike key={i} x={x} h={grown ? h : h * 0.62} lean={lean} p={grown ? p : { body: "#8ea27f", shade: "#768b69", light: "#a9bb98" }} florets={grown ? 6 : 3} />
      ))}
    </g>
  );
}

/* ----------------------------------------------------------------- daisy */

function DaisyHead({ x, y, r, p }: { x: number; y: number; r: number; p: Petal }) {
  return (
    <g transform={`translate(${n1(x)} ${n1(y)})`}>
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse key={i} cx={0} cy={n1(-r * 0.62)} rx={n1(r * 0.24)} ry={n1(r * 0.55)} fill={i % 4 === 3 ? p.shade : p.body} transform={`rotate(${i * 30})`} />
      ))}
      <circle r={n1(r * 0.36)} fill="#e7b23a" />
      <circle cx={n1(r * 0.1)} cy={n1(r * 0.1)} r={n1(r * 0.2)} fill="#c98f22" opacity={0.6} />
    </g>
  );
}

function Daisy({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) return <Sprout height={10} />;
  const heads: [number, number, number][] =
    stage === 1 ? [] : [[-15, -40, 8], [-3, -54, 9], [11, -46, 8.5], [19, -30, 7], [-21, -24, 6.5]];
  return (
    <g>
      <Shadow rx={20} />
      {[-70, -45, -20, 0, 22, 48, 72].map((a, i) => (
        <Leaf key={a} x={0} y={0} length={stage === 1 ? 16 : 20} width={7} angle={a} fill={i % 2 ? LEAF.body : LEAF.dark} rib={false} />
      ))}
      {stage === 1 ? (
        <g>
          <Stem x0={0} y0={0} x1={-4} y1={-28} />
          <Stem x0={0} y0={0} x1={6} y1={-24} />
          <circle cx={-4} cy={-29} r={3} fill={LEAF.light} />
          <circle cx={6} cy={-25} r={2.6} fill={LEAF.light} />
        </g>
      ) : (
        <>
          {heads.map(([x, y], i) => (
            <Stem key={`s${i}`} x0={x / 4} y0={0} x1={x} y1={y} bend={x / 6} width={1.4} />
          ))}
          {heads.map(([x, y, r], i) => (
            <DaisyHead key={`h${i}`} x={x} y={y} r={r} p={p} />
          ))}
        </>
      )}
    </g>
  );
}

/* ------------------------------------------------------------- sunflower */

function SunflowerHead({ x, y, r, p, tilt = 0 }: { x: number; y: number; r: number; p: Petal; tilt?: number }) {
  return (
    <g transform={`translate(${n1(x)} ${n1(y)}) rotate(${tilt})`}>
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse key={i} cx={0} cy={n1(-r * 1.05)} rx={n1(r * 0.28)} ry={n1(r * 0.62)} fill={i % 2 ? p.body : p.shade} transform={`rotate(${i * 22.5})`} />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={`l${i}`} cx={0} cy={n1(-r * 0.98)} rx={n1(r * 0.2)} ry={n1(r * 0.42)} fill={p.light} transform={`rotate(${i * 45 + 200})`} opacity={i < 3 ? 0.9 : 0} />
      ))}
      <circle r={n1(r * 0.66)} fill="#6a4426" />
      <circle cx={n1(-r * 0.12)} cy={n1(-r * 0.12)} r={n1(r * 0.42)} fill="#83552f" />
      <circle cx={n1(-r * 0.2)} cy={n1(-r * 0.2)} r={n1(r * 0.14)} fill="#a06c3c" />
    </g>
  );
}

function Sunflower({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) return <Sprout height={16} />;
  const tall = stage >= 2 ? 104 : 66;
  return (
    <g>
      <Shadow rx={16} />
      <Stem x0={0} y0={0} x1={2} y1={-tall} bend={-4} width={3.4} color="#5f7f40" />
      <Leaf x={0} y={-tall * 0.28} length={26} width={20} angle={-64} fill={LEAF.dark} />
      <Leaf x={1} y={-tall * 0.45} length={24} width={18} angle={58} />
      <Leaf x={1} y={-tall * 0.66} length={20} width={15} angle={-56} fill={LEAF.light} />
      {stage >= 2 ? (
        <>
          <Stem x0={1} y0={-tall * 0.5} x1={-17} y1={-tall * 0.72} bend={-3} width={2.2} color="#5f7f40" />
          <SunflowerHead x={-17} y={-tall * 0.72} r={8} p={p} tilt={-18} />
          <SunflowerHead x={3} y={-tall - 4} r={13} p={p} tilt={8} />
        </>
      ) : (
        <g transform={`translate(2 ${-tall - 5})`}>
          <circle r={7} fill="#7d9a4c" />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M0,-6L2,-10L-2,-10Z" fill="#6b8a40" transform={`rotate(${i * 45})`} />
          ))}
        </g>
      )}
    </g>
  );
}

/* ------------------------------------------------------------- hydrangea */

const FLORETS: [number, number][] = [
  [0, 0], [-5, -3], [5, -3], [-7, 3], [7, 3], [0, -7], [-3, 6], [4, 7], [-9, -2], [9, -1], [-4, -9], [5, -9], [0, 4],
];

function Globe({ x, y, r, p, green = false }: { x: number; y: number; r: number; p: Petal; green?: boolean }) {
  const s = r / 11;
  const colors = green ? ["#a9c08c", "#93ad78", "#bfd1a3"] : [p.body, p.shade, p.light];
  return (
    <g transform={`translate(${n1(x)} ${n1(y)}) scale(${n1(s)})`}>
      <circle r={11} fill={colors[1]} />
      {FLORETS.map(([fx, fy], i) => (
        <g key={i} transform={`translate(${fx} ${fy})`}>
          <circle r={3.4} fill={colors[i % 3 === 2 ? 2 : i % 2]} />
          <circle r={0.9} fill={colors[1]} />
        </g>
      ))}
      <path d="M-9,-4A10,10 0 0 1 -2,-10" stroke={colors[2]} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.8} />
    </g>
  );
}

const HYDRANGEA_LEAVES: [number, number, number, number][] = [
  [-18, -10, -70, 20], [18, -12, 72, 20], [-12, -22, -40, 19], [12, -24, 42, 19], [0, -14, 0, 18], [-22, -24, -84, 16], [22, -26, 84, 16],
];

function Hydrangea({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) return <Sprout height={12} />;
  const grown = stage >= 2;
  return (
    <g>
      <Shadow rx={24} />
      {HYDRANGEA_LEAVES.map(([x, y, a, l], i) => (
        <Leaf key={i} x={x / 2} y={y / 2} length={grown ? l + 4 : l * 0.8} width={l * 0.72} angle={a} fill={i % 3 === 0 ? LEAF.dark : i % 3 === 1 ? LEAF.body : LEAF.light} />
      ))}
      {grown ? (
        <>
          <Globe x={-14} y={-38} r={12} p={p} />
          <Globe x={13} y={-40} r={12.5} p={p} />
          <Globe x={0} y={-52} r={13.5} p={p} />
        </>
      ) : (
        <>
          <Globe x={-8} y={-30} r={7} p={p} green />
          <Globe x={9} y={-33} r={7.5} p={p} green />
        </>
      )}
    </g>
  );
}

/* -------------------------------------------------------------- camellia */

const CAMELLIA_CLUMPS: [number, number, number, string][] = [
  [-30, -40, 30, LEAF.dark], [28, -42, 30, LEAF.dark], [-14, -66, 32, LEAF.body], [16, -70, 30, LEAF.body],
  [0, -92, 26, LEAF.body], [-34, -66, 20, LEAF.body], [34, -66, 20, LEAF.dark], [0, -46, 34, LEAF.body],
  [-18, -94, 16, LEAF.light], [-26, -76, 14, LEAF.light],
];

function CamelliaFlower({ x, y, r, p }: { x: number; y: number; r: number; p: Petal }) {
  return (
    <g transform={`translate(${n1(x)} ${n1(y)})`}>
      {Array.from({ length: 6 }, (_, i) => (
        <circle key={i} cx={0} cy={n1(-r * 0.5)} r={n1(r * 0.52)} fill={i < 2 ? p.light : i < 4 ? p.body : p.shade} transform={`rotate(${i * 60 - 40})`} />
      ))}
      <circle r={n1(r * 0.32)} fill="#eac25a" />
    </g>
  );
}

function Camellia({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) return <Sprout height={16} tint={LEAF.dark} />;
  const s = stage >= 2 ? 1 : 0.62;
  const flowers: [number, number][] = [[-22, -54], [12, -84], [24, -50], [-8, -102], [-30, -82], [6, -60]];
  return (
    <g>
      <Shadow rx={44 * s} ry={6} />
      <g transform={`scale(${s})`}>
        <path d="M-3,0L-2,-30M3,0L4,-28" stroke="#5b4430" strokeWidth={4} strokeLinecap="round" />
        {CAMELLIA_CLUMPS.map(([x, y, r, fill], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={fill} />
        ))}
        {[[-34, -50], [-20, -80], [-4, -104], [14, -78]].map(([x, y], i) => (
          <path key={i} d={`M${x},${y}a7,4 -30 1 1 10,-4`} stroke={LEAF.light} strokeWidth={2} fill="none" opacity={0.7} />
        ))}
        {stage >= 2 ? flowers.map(([x, y], i) => <CamelliaFlower key={i} x={x} y={y} r={8.5} p={p} />) : null}
      </g>
    </g>
  );
}

/* ------------------------------------------------------------ cherry tree */

const CHERRY_CROWN: [number, number, number][] = [
  [-36, -150, 30], [30, -156, 32], [-8, -186, 34], [-46, -124, 22], [44, -126, 22], [4, -140, 30],
  [-22, -206, 22], [22, -200, 24], [-52, -160, 18], [52, -164, 16],
];

function CherryTrunk({ height }: { height: number }) {
  const h = height;
  return (
    <g>
      <path d={`M-7,0C-6,${-h * 0.3} -4,${-h * 0.6} -2,${-h}L3,${-h}C3,${-h * 0.6} 6,${-h * 0.3} 8,0Z`} fill="#6b4a36" />
      <path d={`M1,0C2,${-h * 0.4} 3,${-h * 0.7} 3,${-h}L-2,${-h}C-1,${-h * 0.7} -2,${-h * 0.4} -3,0Z`} fill="#8a6247" opacity={0.6} />
      <path d={`M-2,${-h * 0.62}C-12,${-h * 0.72} -22,${-h * 0.78} -32,${-h * 0.92}M2,${-h * 0.7}C12,${-h * 0.8} 22,${-h * 0.86} 30,${-h * 0.98}M0,${-h * 0.9}C-6,${-h * 1.05} -10,${-h * 1.14} -10,${-h * 1.24}`} stroke="#6b4a36" strokeWidth={3.4} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Cherry({ stage, p }: { stage: number; p: Petal }) {
  if (stage === 0) {
    return (
      <g>
        <Shadow rx={10} ry={3} />
        <Stem x0={0} y0={0} x1={1} y1={-42} color="#6b4a36" width={2.4} />
        <Leaf x={1} y={-40} length={12} width={7} angle={-40} rib={false} />
        <Leaf x={1} y={-34} length={11} width={6} angle={50} fill={LEAF.light} rib={false} />
        <Leaf x={1} y={-26} length={10} width={6} angle={-60} fill={LEAF.dark} rib={false} />
      </g>
    );
  }
  if (stage === 1) {
    return (
      <g>
        <Shadow rx={26} ry={5} />
        <g transform="scale(0.62)">
          <CherryTrunk height={150} />
          {CHERRY_CROWN.slice(0, 7).map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y + 10} r={r * 0.9} fill={i % 3 === 0 ? LEAF.dark : i % 3 === 1 ? LEAF.body : LEAF.light} />
          ))}
        </g>
      </g>
    );
  }
  const full = stage >= 3;
  return (
    <g>
      <Shadow rx={46} ry={7} />
      <CherryTrunk height={140} />
      {CHERRY_CROWN.map(([x, y, r], i) => (
        <circle key={`g${i}`} cx={x + 2} cy={y + 4} r={r} fill={full ? p.shade : i % 2 ? LEAF.body : p.shade} />
      ))}
      {CHERRY_CROWN.map(([x, y, r], i) => (
        <circle key={`b${i}`} cx={x - 2} cy={y - 2} r={r * 0.82} fill={i % 3 === 0 ? p.body : i % 3 === 1 ? p.light : p.body} />
      ))}
      {CHERRY_CROWN.slice(0, full ? 10 : 6).map(([x, y, r], i) => (
        <circle key={`l${i}`} cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.32} fill="#fff4f6" opacity={0.75} />
      ))}
      {full ? (
        <g fill={p.body}>
          {[[-40, -4], [-18, -2], [26, -3], [44, -5], [6, -1]].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx={2.6} ry={1.4} transform={`rotate(${i * 37} ${x} ${y})`} />
          ))}
        </g>
      ) : null}
    </g>
  );
}

/* ------------------------------------------------------------------ entry */

const FORMS: Record<PlantForm, (props: { stage: number; p: Petal }) => ReactNode> = {
  tulip: Tulip,
  rose: Rose,
  lotus: Lotus,
  lavender: Lavender,
  daisy: Daisy,
  sunflower: Sunflower,
  hydrangea: Hydrangea,
  camellia: Camellia,
  cherry: Cherry,
};

/** A plant at its stage, filling its slot's box (foot at the bottom centre). */
export function PlantArt({
  species,
  stage,
  className,
  style,
}: {
  species: SpeciesId;
  stage: number;
  className?: string;
  style?: CSSProperties;
}) {
  const look = PLANT_LOOKS[species];
  const box = FORM_BOX[look.form];
  const Form = FORMS[look.form];
  return (
    <svg
      viewBox={`${-box.width / 2} ${-box.height} ${box.width} ${box.height}`}
      preserveAspectRatio="xMidYMax meet"
      overflow="visible"
      className={className}
      style={style}
      aria-hidden
      focusable="false"
    >
      {stage === 0 && MARKED_FORMS.has(look.form) && <Marker p={look.petal} />}
      <Form stage={stage} p={look.petal} />
    </svg>
  );
}

/** The plant on its own, at a size for panels and pickers (not in a slot). */
export function PlantPortrait({ species, stage, className }: { species: SpeciesId; stage: number; className?: string }) {
  const look = PLANT_LOOKS[species];
  const box = FORM_BOX[look.form];
  const pad = 6;
  // Frame the drawing tightly: beds and trees are taller than they are wide.
  const grown = look.form === "lotus" ? 56 : look.form === "camellia" ? 130 : look.form === "cherry" ? 240 : 100;
  // A seedling is small in any form: frame it closer so it reads in a panel.
  const height = stage === 0 ? Math.min(grown, 48) : grown;
  // Lotus pads spread wider than the flower stands tall.
  const width = look.form === "lotus" ? box.width + 30 : Math.max(box.width, height * 0.8);
  const Form = FORMS[look.form];
  return (
    <svg
      viewBox={`${-width / 2 - pad} ${-height - pad} ${width + pad * 2} ${height + pad * 2}`}
      className={className}
      aria-hidden
      focusable="false"
    >
      <Form stage={stage} p={look.petal} />
    </svg>
  );
}

/* ------------------------------------------------------------ cut flowers */

/**
 * One stem of a species, cut, for a vase in the cottage: the same heads as
 * the garden's plants (so a blue rose indoors is the blue rose outside),
 * on a stem of `length` from (0, 0) at the vessel's mouth towards `angle`
 * degrees from upright. A lotus floats (no stem); lavender is a spike; a
 * cherry is a short branch of blossom.
 */
export function CutFlower({ species, length, angle, size = 1 }: { species: SpeciesId; length: number; angle: number; size?: number }) {
  const look = PLANT_LOOKS[species];
  const p = look.petal;
  const rad = (angle * Math.PI) / 180;
  const x = Math.sin(rad) * length;
  const y = -Math.cos(rad) * length;
  const bend = angle * 0.08;
  switch (look.form) {
    case "lotus":
      return <LotusFlower x={0} y={0} s={0.55 * size} p={p} />;
    case "lavender":
      return (
        <g transform={`rotate(${n1(angle)})`}>
          <Spike x={0} h={length + 10} lean={0} p={p} florets={6} />
        </g>
      );
    case "cherry":
      return (
        <g>
          <Stem x0={0} y0={0} x1={x} y1={y} bend={bend} width={2.4} color="#6b4a36" />
          <path d={`M${n1(x * 0.6)},${n1(y * 0.6)}l${n1(-10 * size)},${n1(-8 * size)}M${n1(x * 0.75)},${n1(y * 0.75)}l${n1(10 * size)},${n1(-6 * size)}`} stroke="#6b4a36" strokeWidth={1.6} strokeLinecap="round" />
          {[0.55, 0.7, 0.85, 1, 0.62, 0.8].map((t, i) => (
            <circle key={i} cx={n1(x * t + (i % 2 ? 7 : -7) * size)} cy={n1(y * t - 4 * size)} r={n1(4.2 * size)} fill={i % 3 === 0 ? p.light : i % 3 === 1 ? p.body : p.shade} />
          ))}
        </g>
      );
    default: {
      const head: ReactNode =
        look.form === "tulip" ? (
          <g transform={`translate(${n1(x)} ${n1(y)}) scale(${n1(0.7 * size)}) rotate(${n1(angle * 0.5)})`}>
            <TulipHead x={0} y={0} p={p} open={0.9} />
          </g>
        ) : look.form === "rose" ? (
          <RoseBloom x={x} y={y} r={6.5 * size} p={p} />
        ) : look.form === "daisy" ? (
          <DaisyHead x={x} y={y} r={7 * size} p={p} />
        ) : look.form === "sunflower" ? (
          <SunflowerHead x={x} y={y} r={7 * size} p={p} tilt={angle} />
        ) : look.form === "hydrangea" ? (
          <Globe x={x} y={y} r={9 * size} p={p} />
        ) : (
          <CamelliaFlower x={x} y={y} r={7 * size} p={p} />
        );
      return (
        <g>
          <Stem x0={0} y0={0} x1={x} y1={y} bend={bend} width={1.4} />
          {look.form === "rose" || look.form === "camellia" ? <Leaf x={x * 0.55} y={y * 0.55} length={7} width={4} angle={angle + 50} rib={false} /> : null}
          {head}
        </g>
      );
    }
  }
}
