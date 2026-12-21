/**
 * The Heartwood itself, at each of its five stages: drawn in scene units
 * (scene/heartwood.ts), its foot at TREE.
 *
 * Each stage is its own structure, not the last one scaled: a sapling's
 * leader and two twigs; a young tree's forked limbs and first roots; a
 * spreading crown over a knotted trunk; low sweeping limbs on buttress
 * roots; and at last an ancient, asymmetric tree with a great drooping limb
 * hung with fronds, arching roots and a golden crown.
 *
 * Some milestones change the tree within its stage (a second branch,
 * reaching branches, a nest, lanterns, ribbons, hollows, rare blossoms);
 * they are drawn here, from the set of milestones reached. What glows at
 * night (veins, starlit roots, lanterns) is drawn separately, above the
 * night tint (TreeLights).
 *
 * Light from the upper left: each limb is a dark body with a lighter,
 * narrower one laid over its upper-left side; each crown clump is a dark
 * base, a body and a light cap. No strokes except twigs and grooves.
 */
import type { ReactNode } from "react";
import type { HeartwoodMilestoneId, HeartwoodStage } from "../../constants";
import { TREE, TREE_ANCHORS } from "../../scene/heartwood";
import { BARK, CROWN_TONES, GOLD, GLOW, SHADOW, type CrownTone } from "./looks";
import hw from "./heartwood.module.css";

type Limb = [x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, bend?: number];
type Clump = [x: number, y: number, r: number];

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A tapered, gently bent limb (or root) from (x0, y0) to (x1, y1), as one closed shape. */
export function limbPath([x0, y0, x1, y1, w0, w1, bend = 0]: Limb): string {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const mx = (x0 + x1) / 2 + nx * bend;
  const my = (y0 + y1) / 2 + ny * bend;
  const a = w0 / 2;
  const b = w1 / 2;
  const m = (w0 + w1) / 4;
  const p = (x: number, y: number) => `${r1(x)},${r1(y)}`;
  return [
    `M${p(x0 + nx * a, y0 + ny * a)}`,
    `Q${p(mx + nx * m, my + ny * m)} ${p(x1 + nx * b, y1 + ny * b)}`,
    `Q${p(x1 + ux * b * 1.4, y1 + uy * b * 1.4)} ${p(x1 - nx * b, y1 - ny * b)}`,
    `Q${p(mx - nx * m, my - ny * m)} ${p(x0 - nx * a, y0 - ny * a)}Z`,
  ].join("");
}

function Limbs({ limbs }: { limbs: Limb[] }) {
  return (
    <g>
      {limbs.map((l, i) => (
        <path key={`d${i}`} d={limbPath(l)} fill={BARK.dark} />
      ))}
      {limbs.map(([x0, y0, x1, y1, w0, w1, bend], i) => (
        <path
          key={`l${i}`}
          d={limbPath([x0 - w0 * 0.14, y0 - w0 * 0.08, x1 - w1 * 0.14, y1 - w1 * 0.1, w0 * 0.62, w1 * 0.6, bend])}
          fill={BARK.body}
        />
      ))}
    </g>
  );
}

/** A crown: every clump's dark base, then every body, then the light caps, so it reads as one mass. */
function Crown({ clumps, tone, gold, rim }: { clumps: Clump[]; tone: CrownTone; gold?: boolean; rim?: boolean }) {
  return (
    <g>
      {clumps.map(([x, y, r], i) => (
        <circle key={`d${i}`} cx={x + r * 0.1} cy={y + r * 0.14} r={r} fill={tone.dark} />
      ))}
      {rim
        ? clumps.map(([x, y, r], i) =>
            [0.35, 0.95, 1.6].map((a, j) => (
              <ellipse
                key={`r${i}-${j}`}
                cx={x + Math.cos(a) * r * 1.02}
                cy={y + Math.sin(a) * r * 1.02 + r * 0.1}
                rx={r * 0.16}
                ry={r * 0.09}
                transform={`rotate(${(a * 180) / Math.PI + 90} ${x + Math.cos(a) * r * 1.02} ${y + Math.sin(a) * r * 1.02 + r * 0.1})`}
                fill={tone.dark}
              />
            )),
          )
        : null}
      {clumps.map(([x, y, r], i) => (
        <circle key={`b${i}`} cx={x} cy={y} r={r * 0.86} fill={tone.body} />
      ))}
      {clumps.map(([x, y, r], i) => (
        <circle key={`l${i}`} cx={x - r * 0.26} cy={y - r * 0.3} r={r * 0.52} fill={tone.light} opacity={0.92} />
      ))}
      {clumps
        .filter((_, i) => i % 2 === 0)
        .map(([x, y, r], i) => (
          <circle key={`g${i}`} cx={x - r * 0.42} cy={y - r * 0.46} r={r * (gold ? 0.15 : 0.2)} fill={gold ? GOLD.glint : tone.glint} opacity={gold ? 0.6 : 0.85} />
        ))}
      {gold
        ? clumps
            .filter((_, i) => i % 3 === 1)
            .map(([x, y, r], i) => <circle key={`w${i}`} cx={x + r * 0.2} cy={y - r * 0.5} r={r * 0.12} fill={GOLD.warm} opacity={0.55} />)
        : null}
    </g>
  );
}

/* ------------------------------------------------------------ the forms */

type Form = {
  trunk: Limb;
  /** Where the trunk divides: its top, for the canopy's sway and the lights left on it. */
  top: [number, number];
  roots: Limb[];
  limbs: Limb[];
  /** Limbs a milestone adds: drawn with their clumps when it is reached. */
  extra?: { milestone: HeartwoodMilestoneId; limbs: Limb[]; clumps: Clump[] };
  clumps: Clump[];
  tone: CrownTone;
  /** A few twigs, as strokes, where the crown is thin. */
  twigs: string[];
  /** Grooves in the bark (strokes). */
  grooves: string[];
  shadow: { rx: number; ry: number };
};

const { cx: X, base: B } = TREE;

const FORMS: Record<HeartwoodStage, Form> = {
  1: {
    trunk: [X, B, X + 4, 488, 15, 6, 3],
    top: [X + 4, 500],
    roots: [
      [X - 6, B - 2, X - 30, B + 6, 6, 2, 2],
      [X + 6, B - 2, X + 30, B + 5, 6, 2, -2],
    ],
    limbs: [[X + 2, 562, X + 46, 520, 5, 2, -4]],
    extra: { milestone: "second-branch", limbs: [[X, 590, X - 48, 554, 5, 2, 5]], clumps: [[X - 52, 546, 17], [X - 34, 536, 12]] },
    clumps: [[X + 6, 474, 24], [X - 16, 494, 16], [X + 28, 492, 17], [X + 48, 514, 16], [X + 12, 452, 14]],
    tone: CROWN_TONES.young,
    twigs: [`M${X + 4},500L${X - 6},470`, `M${X + 30},530L${X + 58},528`],
    grooves: [],
    shadow: { rx: 46, ry: 7 },
  },
  2: {
    trunk: [X, B, X + 6, 470, 34, 15, -6],
    top: [X + 6, 486],
    roots: [
      [X - 14, B - 4, X - 70, B + 14, 12, 3, 4],
      [X + 14, B - 4, X + 72, B + 12, 12, 3, -4],
      [X - 4, B - 2, X - 30, B + 22, 9, 2],
      [X + 6, B - 2, X + 42, B + 20, 8, 2],
    ],
    limbs: [
      [X, 540, X - 86, 456, 12, 4, 8],
      [X + 6, 510, X + 98, 440, 11, 4, -8],
      [X + 4, 480, X - 56, 388, 9, 3, 6],
      [X + 6, 476, X + 30, 350, 12, 4, -4],
      [X + 8, 490, X + 72, 396, 8, 3],
    ],
    extra: {
      milestone: "reaching-branches",
      limbs: [
        [X - 4, 575, X - 136, 500, 10, 3, 10],
        [X + 8, 560, X + 148, 486, 9, 3, -10],
      ],
      clumps: [[X - 138, 490, 32], [X + 150, 478, 30], [X - 110, 474, 22], [X + 130, 458, 22]],
    },
    clumps: [
      [X - 86, 446, 40], [X - 52, 380, 44], [X, 350, 40], [X + 36, 340, 46], [X + 84, 384, 42],
      [X + 102, 436, 38], [X - 28, 414, 34], [X + 50, 420, 32], [X + 10, 392, 30], [X - 100, 410, 26],
    ],
    tone: CROWN_TONES.young,
    twigs: [`M${X - 86},456L${X - 116},446`, `M${X + 98},440L${X + 126},430`],
    grooves: [`M${X - 4},630C${X - 2},590 ${X + 2},540 ${X + 2},500`],
    shadow: { rx: 96, ry: 12 },
  },
  3: {
    trunk: [X, B, X + 8, 430, 64, 30, -8],
    top: [X + 8, 452],
    roots: [
      [X - 24, B - 10, X - 110, B + 18, 22, 4, 6],
      [X + 24, B - 10, X + 112, B + 16, 22, 4, -6],
      [X - 10, B - 4, X - 56, B + 34, 14, 3],
      [X + 12, B - 4, X + 60, B + 36, 14, 3],
      [X - 30, B - 14, X - 150, B, 12, 2, 8],
      [X + 30, B - 14, X + 148, B - 2, 12, 2, -8],
    ],
    limbs: [
      [X, 470, X - 150, 370, 26, 8, 14],
      [X + 12, 460, X + 160, 360, 24, 8, -14],
      [X + 4, 440, X - 40, 250, 20, 6, 8],
      [X + 10, 436, X + 80, 240, 20, 6, -8],
      [X - 100, 400, X - 210, 360, 10, 3],
      [X + 130, 380, X + 240, 350, 10, 3],
      [X - 10, 520, X - 170, 450, 12, 3, 10],
    ],
    clumps: [
      [600, 350, 52], [650, 300, 60], [720, 250, 66], [800, 226, 70], [880, 240, 66], [952, 292, 60], [1010, 344, 50],
      [560, 392, 36], [1050, 386, 36], [700, 330, 56], [800, 300, 60], [900, 330, 56], [760, 382, 44], [850, 386, 44],
      [640, 412, 34], [960, 412, 34], [800, 184, 44], [700, 208, 38], [900, 202, 40],
    ],
    tone: { ...CROWN_TONES.grown, body: CROWN_TONES.young.body, light: CROWN_TONES.young.light },
    twigs: [`M${X - 170},450L${X - 196},446`, `M${X + 240},350L${X + 262},342`],
    grooves: [`M${X - 10},636C${X - 8},590 ${X - 4},530 ${X},470`, `M${X + 16},630C${X + 18},580 ${X + 16},520 ${X + 14},470`],
    shadow: { rx: 170, ry: 18 },
  },
  4: {
    trunk: [X, B + 2, X + 12, 400, 104, 44, -10],
    top: [X + 12, 420],
    roots: [
      [X - 36, B - 10, X - 160, B + 26, 36, 6, 8],
      [X + 36, B - 10, X + 162, B + 24, 36, 6, -8],
      [X - 20, B - 4, X - 76, B + 50, 22, 4],
      [X + 22, B - 4, X + 80, B + 52, 22, 4],
      [X - 48, B - 20, X - 240, B + 2, 18, 3, 12],
      [X + 48, B - 20, X + 246, B, 18, 3, -12],
      [X, B - 2, X + 6, B + 40, 16, 3],
    ],
    limbs: [
      [X - 10, 470, X - 260, 382, 38, 10, 26],
      [X + 20, 460, X + 280, 376, 34, 10, -24],
      [X + 4, 420, X - 100, 200, 30, 8, 12],
      [X + 16, 414, X + 130, 190, 30, 8, -12],
      [X, 410, X + 6, 120, 26, 6],
      [X - 140, 330, X - 280, 290, 12, 3],
      [X + 180, 300, X + 310, 270, 12, 3],
      [X - 80, 280, X - 200, 200, 12, 3],
      [X + 100, 260, X + 210, 180, 12, 3],
    ],
    clumps: [
      [470, 330, 50], [540, 280, 64], [610, 220, 74], [690, 170, 80], [780, 140, 84], [870, 150, 80], [950, 190, 76],
      [1030, 250, 66], [1110, 310, 52], [520, 360, 40], [1080, 350, 42], [640, 280, 70], [740, 240, 74], [840, 230, 74],
      [940, 270, 70], [700, 330, 56], [900, 340, 56], [800, 318, 50], [600, 360, 36], [1000, 370, 36], [760, 92, 50],
      [860, 98, 48], [660, 112, 44], [960, 122, 44],
    ],
    tone: CROWN_TONES.grown,
    twigs: [`M${X - 260},382L${X - 296},392`, `M${X + 280},376L${X + 316},388`],
    grooves: [
      `M${X - 24},640C${X - 22},590 ${X - 16},520 ${X - 10},440`,
      `M${X + 8},644C${X + 10},590 ${X + 12},520 ${X + 12},450`,
      `M${X + 34},636C${X + 34},580 ${X + 30},520 ${X + 26},460`,
    ],
    shadow: { rx: 250, ry: 22 },
  },
  5: {
    trunk: [X, B + 4, X + 16, 380, 152, 60, -12],
    top: [X + 16, 400],
    roots: [
      [X - 54, B - 10, X - 200, B + 40, 50, 8, 12],
      [X + 54, B - 10, X + 250, B + 34, 50, 8, -14],
      [X - 30, B - 2, X - 110, B + 66, 30, 5],
      [X + 30, B - 2, X + 112, B + 68, 30, 5],
      [X - 70, B - 24, X - 250, B + 8, 26, 4, 14],
      [X + 70, B - 24, X + 310, B + 2, 26, 4, -16],
      [X, B, X - 10, B + 62, 22, 4],
      // the arching root, to the right
      [X + 100, B + 12, X + 155, B - 22, 14, 10, -6],
      [X + 155, B - 22, X + 212, B + 22, 10, 5, -6],
    ],
    limbs: [
      // the great limb, sweeping left and drooping
      [X - 10, 450, X - 240, 330, 48, 20, 30],
      [X - 240, 330, X - 440, 360, 20, 7, 30],
      [X + 30, 430, X + 300, 330, 44, 12, -28],
      [X + 300, 330, X + 420, 300, 12, 4],
      [X + 6, 400, X - 120, 160, 36, 10, 14],
      [X + 22, 396, X + 160, 140, 36, 10, -14],
      [X + 12, 390, X + 20, 70, 30, 8],
      [X - 150, 260, X - 280, 200, 14, 4],
      [X + 190, 220, X + 330, 170, 14, 4],
      [X - 80, 200, X - 160, 90, 12, 3],
      [X + 130, 180, X + 200, 80, 12, 3],
    ],
    clumps: [
      [380, 330, 40], [440, 300, 54], [510, 250, 66], [580, 190, 78], [660, 140, 84], [750, 100, 88], [850, 96, 88],
      [940, 130, 84], [1020, 180, 76], [1090, 240, 64], [1160, 290, 50], [1220, 310, 36], [560, 290, 64], [650, 240, 76],
      [750, 210, 80], [850, 206, 80], [950, 236, 76], [1040, 290, 60], [700, 300, 60], [880, 300, 62], [790, 280, 56],
      [620, 340, 40], [980, 350, 44], [700, 52, 44], [800, 36, 48], [900, 44, 46], [600, 84, 44], [1000, 84, 44],
    ],
    tone: CROWN_TONES.grown,
    twigs: [`M${X + 420},300L${X + 452},296`],
    grooves: [
      `M${X - 44},648C${X - 40},590 ${X - 30},510 ${X - 20},420`,
      `M${X - 6},652C${X - 2},590 ${X + 4},500 ${X + 8},420`,
      `M${X + 36},648C${X + 40},590 ${X + 40},510 ${X + 34},430`,
      `M${X + 62},636C${X + 60},590 ${X + 54},530 ${X + 46},470`,
    ],
    shadow: { rx: 330, ry: 26 },
  },
};

export const TREE_TOP: Record<HeartwoodStage, [number, number]> = {
  1: FORMS[1].top,
  2: FORMS[2].top,
  3: FORMS[3].top,
  4: FORMS[4].top,
  5: FORMS[5].top,
};

/** Fronds hanging from the fifth stage's great limb: its own silhouette. */
function Fronds() {
  const strands: [number, number, number][] = [
    [372, 352, 96], [398, 344, 118], [424, 336, 84], [452, 326, 128], [480, 318, 98], [508, 312, 74], [536, 306, 108],
  ];
  return (
    <g className={hw.fronds}>
      {strands.map(([x, y, len], i) => (
        <g key={i}>
          <path d={`M${x},${y}Q${x - 4},${y + len / 2} ${x + 2},${y + len}`} stroke={BARK.dark} strokeWidth={1.4} fill="none" opacity={0.6} />
          {Array.from({ length: Math.floor(len / 14) }, (_, j) => {
            const t = (j + 0.5) / Math.floor(len / 14);
            const fx = x - 2 + Math.sin(t * 3) * 3;
            const fy = y + t * len;
            return (
              <g key={j}>
                <ellipse cx={fx - 4} cy={fy} rx={6} ry={3.6} fill={CROWN_TONES.grown.body} transform={`rotate(30 ${fx - 4} ${fy})`} />
                <ellipse cx={fx + 4} cy={fy + 4} rx={6} ry={3.6} fill={j % 2 ? CROWN_TONES.grown.light : CROWN_TONES.grown.dark} transform={`rotate(-30 ${fx + 4} ${fy + 4})`} />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}

/** A small round nest of twigs, two birds' heads over its rim (they look about). */
function Nest({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path d={`M${x - 26},${y}C${x - 22},${y + 16} ${x + 22},${y + 16} ${x + 26},${y}Z`} fill="#8a6a48" />
      <path d={`M${x - 26},${y}C${x - 12},${y + 6} ${x + 12},${y + 6} ${x + 26},${y}`} stroke="#a7865e" strokeWidth={3} fill="none" />
      <path d={`M${x - 20},${y + 6}L${x + 16},${y + 10}M${x - 14},${y + 11}L${x + 20},${y + 5}`} stroke="#6f5338" strokeWidth={1.2} />
      <g className={hw.peek}>
        <circle cx={x - 8} cy={y - 6} r={7} fill="#8c6c52" />
        <circle cx={x - 10} cy={y - 8} r={1.4} fill="#2f2620" />
        <path d={`M${x - 15},${y - 6}L${x - 20},${y - 5}L${x - 15},${y - 4}Z`} fill="#d9a54a" />
      </g>
      <g className={hw.peek} style={{ animationDelay: "-3.5s" }}>
        <circle cx={x + 8} cy={y - 5} r={6.4} fill="#b0694a" />
        <circle cx={x + 10} cy={y - 7} r={1.3} fill="#2f2620" />
        <path d={`M${x + 14},${y - 5}L${x + 19},${y - 4}L${x + 14},${y - 3}Z`} fill="#d9a54a" />
      </g>
    </g>
  );
}

/** A lantern on a short cord from a branch. */
function HangingLantern({ x, y, i }: { x: number; y: number; i: number }) {
  return (
    <g className={hw.lanternSwing} style={{ animationDelay: `${-i * 1.7}s`, transformOrigin: `${x}px ${y - 26}px` }}>
      <path d={`M${x},${y - 26}L${x},${y - 10}`} stroke="#5b4632" strokeWidth={1.2} />
      <path d={`M${x - 7},${y - 10}L${x + 7},${y - 10}L${x + 9},${y + 10}L${x - 9},${y + 10}Z`} fill="#f4dca2" />
      <path d={`M${x - 8},${y - 12}L${x + 8},${y - 12}L${x + 5},${y - 16}L${x - 5},${y - 16}Z`} fill="#6b5039" />
      <rect x={x - 9} y={y + 10} width={18} height={3} fill="#6b5039" />
      <path d={`M${x + 2},${y - 8}L${x + 5},${y + 8}`} stroke="#e7c27a" strokeWidth={2} />
    </g>
  );
}

/** Ribbons tied to a branch, one for each colour of a week seen through. */
function Ribbons({ x, y }: { x: number; y: number }) {
  const colours = ["#c9566a", "#d8bb76", "#7e9fc4", "#e8a6b8"];
  return (
    <g>
      {colours.map((c, i) => (
        <path
          key={c}
          className={hw.ribbon}
          style={{ animationDelay: `${-i * 1.3}s`, transformOrigin: `${x + i * 9}px ${y}px` }}
          d={`M${x + i * 9},${y}C${x + i * 9 - 4},${y + 14} ${x + i * 9 + 6},${y + 26} ${x + i * 9 + 1},${y + 40 + (i % 2) * 8}`}
          stroke={c}
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <path d={`M${x - 4},${y}L${x + 32},${y}`} stroke="#c9566a" strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

/** Rare blossoms: pale five-petal flowers among the leaves. */
function Blossoms({ clumps }: { clumps: Clump[] }) {
  return (
    <g>
      {clumps
        .filter((_, i) => i % 4 === 0)
        .flatMap(([x, y, r], i) =>
          [
            [x - r * 0.3, y - r * 0.1],
            [x + r * 0.35, y + r * 0.25],
          ].map(([bx, by], j) => (
            <g key={`${i}-${j}`}>
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cx={bx} cy={by - 4} rx={2.8} ry={4.4} fill={j ? "#f7e3ea" : "#f3cfdb"} transform={`rotate(${a} ${bx} ${by})`} />
              ))}
              <circle cx={bx} cy={by} r={1.8} fill="#efd27c" />
            </g>
          )),
        )}
    </g>
  );
}

/** Hollows high in the branches, each keeping a small glint. */
function Hollows({ at }: { at: [number, number][] }) {
  return (
    <g>
      {at.map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y} rx={9} ry={13} fill={BARK.groove} />
          <ellipse cx={x + 1} cy={y + 2} rx={6} ry={9} fill="#2c211b" />
          <circle cx={x + 2} cy={y + 4} r={1.8} fill={GOLD.glint} className={hw.glint} style={{ animationDelay: `${-i * 2.2}s` }} />
        </g>
      ))}
    </g>
  );
}

export type TreeProps = {
  stage: HeartwoodStage;
  has: ReadonlySet<HeartwoodMilestoneId>;
  /** Milestones that just arrived: drawn growing in. */
  fresh?: ReadonlySet<HeartwoodMilestoneId>;
};

/** The tree behind its own roots' shadow, with its crown in a group that sways. */
export function HeartwoodTree({ stage, has, fresh }: TreeProps) {
  const form = FORMS[stage];
  const anchors = TREE_ANCHORS[stage];
  const extra = form.extra && has.has(form.extra.milestone) ? form.extra : null;
  const extraFresh = !!(extra && fresh?.has(extra.milestone));
  const arrive = (id: HeartwoodMilestoneId) => (fresh?.has(id) ? hw.arrive : undefined);
  const [tx, ty] = form.top;
  const clumps = extra ? [...form.clumps, ...extra.clumps] : form.clumps;

  const crown: ReactNode = (
    <g className={hw.canopy} style={{ transformOrigin: `${tx}px ${ty}px` }}>
      {form.twigs.map((d, i) => (
        <path key={i} d={d} stroke={BARK.dark} strokeWidth={2} strokeLinecap="round" fill="none" />
      ))}
      <Crown clumps={form.clumps} tone={form.tone} gold={stage === 5} rim={stage >= 3} />
      {extra ? (
        <g className={extraFresh ? hw.arrive : undefined}>
          <Crown clumps={extra.clumps} tone={form.tone} />
        </g>
      ) : null}
      {stage >= 4 && has.has("rare-blooms") ? (
        <g className={arrive("rare-blooms")}>
          <Blossoms clumps={clumps} />
        </g>
      ) : null}
    </g>
  );

  return (
    <g>
      <ellipse cx={X} cy={B + 6} rx={form.shadow.rx} ry={form.shadow.ry} fill={SHADOW.fill} opacity={SHADOW.opacity} />
      <Limbs limbs={form.roots} />
      <path d={limbPath(form.trunk)} fill={BARK.dark} />
      <path
        d={limbPath([form.trunk[0] - form.trunk[4] * 0.12, form.trunk[1], form.trunk[2] - form.trunk[5] * 0.16, form.trunk[3], form.trunk[4] * 0.66, form.trunk[5] * 0.6, form.trunk[6]])}
        fill={BARK.body}
      />
      {stage >= 4 ? (
        <path
          d={limbPath([form.trunk[0] - form.trunk[4] * 0.26, form.trunk[1] - 30, form.trunk[2] - form.trunk[5] * 0.3, form.trunk[3] + 30, form.trunk[4] * 0.16, form.trunk[5] * 0.12, form.trunk[6]])}
          fill={stage === 5 ? BARK.silver : BARK.light}
          opacity={stage === 5 ? 0.4 : 0.5}
        />
      ) : null}
      {form.grooves.map((d, i) => (
        <path key={i} d={d} stroke={BARK.groove} strokeWidth={stage >= 4 ? 3 : 2} strokeLinecap="round" fill="none" opacity={0.55} />
      ))}
      {stage >= 3 ? (
        // a knot where an old branch fell
        <g>
          <ellipse cx={X + 14} cy={560} rx={stage === 3 ? 7 : 10} ry={stage === 3 ? 9 : 13} fill={BARK.groove} />
          <ellipse cx={X + 13} cy={559} rx={stage === 3 ? 3.5 : 5} ry={stage === 3 ? 5 : 7} fill={BARK.light} opacity={0.5} />
        </g>
      ) : null}
      {extra ? (
        <g className={extraFresh ? hw.arrive : undefined}>
          <Limbs limbs={extra.limbs} />
        </g>
      ) : null}
      <Limbs limbs={form.limbs} />
      {stage === 5 ? <Fronds /> : null}
      {crown}
      {stage === 5 && has.has("branch-hollows") ? (
        <g className={arrive("branch-hollows")}>
          <Hollows at={anchors.hollows} />
        </g>
      ) : null}
      {stage >= 3 && has.has("nesting-birds") ? (
        <g className={arrive("nesting-birds")}>
          <Nest x={anchors.nest[0]} y={anchors.nest[1]} />
        </g>
      ) : null}
      {has.has("wishing-ribbons") ? (
        <g className={arrive("wishing-ribbons")}>
          <Ribbons x={anchors.ribbon[0]} y={anchors.ribbon[1]} />
        </g>
      ) : null}
      {stage >= 4 && has.has("hanging-lanterns") ? (
        <g className={arrive("hanging-lanterns")}>
          {anchors.lanterns.map(([x, y], i) => (
            <HangingLantern key={i} x={x} y={y} i={i} />
          ))}
        </g>
      ) : null}
    </g>
  );
}

/**
 * What the tree lights after dark, above the night tint: the veins in its
 * bark (night-glow), its starlit roots, its lanterns, and at the fifth stage
 * a little warmth in its crown. Also the lights the two of you left today.
 */
export function TreeLights({ stage, has, lights }: { stage: HeartwoodStage; has: ReadonlySet<HeartwoodMilestoneId>; lights: number }) {
  const form = FORMS[stage];
  const anchors = TREE_ANCHORS[stage];
  const [, , tx, ty] = form.trunk;
  return (
    <g>
      {has.has("night-glow") && stage >= 3 ? (
        <g className={hw.breathe}>
          {form.grooves.map((d, i) => (
            <g key={i}>
              <path d={d} stroke={GLOW.vein} strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.08} />
              <path d={d} stroke={GLOW.vein} strokeWidth={1.6} strokeLinecap="round" strokeDasharray="16 22" strokeDashoffset={i * 11} fill="none" opacity={0.6} />
            </g>
          ))}
          <path
            d={`M${X},${B - 10}C${X + 2},${(B + ty) / 2} ${tx - 4},${ty + 40} ${tx},${ty + 10}`}
            stroke={GLOW.vein}
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeDasharray="10 18"
            fill="none"
            opacity={0.45}
          />
        </g>
      ) : null}
      {stage === 5 && has.has("starlit-roots")
        ? form.roots.map(([, , x1, y1], i) => (
            // only some twinkle (the animation budget); the rest shine still
            <g key={i} className={i % 3 === 0 ? hw.twinkle : undefined} style={{ animationDelay: `${-i * 0.9}s` }}>
              <circle cx={x1} cy={y1} r={10} fill="url(#tj-grove-glow)" />
              <circle cx={x1} cy={y1} r={2.2} fill="#fff8e6" />
            </g>
          ))
        : null}
      {stage === 5 ? <ellipse cx={anchors.crown.cx} cy={anchors.crown.cy} rx={anchors.crown.rx * 0.8} ry={anchors.crown.ry * 0.6} fill="url(#tj-grove-crown)" opacity={0.5} /> : null}
      {stage >= 4 && has.has("hanging-lanterns")
        ? anchors.lanterns.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={46} fill="url(#tj-grove-lamp)" />)
        : null}
      {Array.from({ length: Math.min(lights, 2) }, (_, i) => {
        const [x, y] = lightAt(stage, i);
        return <circle key={`m${i}`} cx={x} cy={y} r={40} fill="url(#tj-grove-lamp)" />;
      })}
    </g>
  );
}

/** Where today's lights rest on the bark: low on the trunk, either side. */
export function lightAt(stage: HeartwoodStage, i: number): [number, number] {
  const [, y0, , y1, w0] = FORMS[stage].trunk;
  const y = y0 - (y0 - y1) * (i ? 0.42 : 0.3);
  return [X + (i ? 1 : -1) * Math.max(10, w0 * 0.22), y];
}
