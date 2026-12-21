/**
 * A small, still picture of the Heartwood for Home: the tree at its stage,
 * with every change grown so far, in the clearing at the world's time of
 * day. The same drawings as the Grove (tree.tsx, ecosystem.tsx), framed on
 * the tree, with nothing moving (`.still`): Home stays quiet. Server
 * rendered, no hooks.
 */
import type { HeartwoodMilestoneId, HeartwoodStage, Phase } from "../../constants";
import { GROVE_SCENE, TREE, TREE_ANCHORS } from "../../scene/heartwood";
import { groveFeatures } from "./ecosystem";
import { GROUND, WATER } from "./looks";
import { HeartwoodTree } from "./tree";
import hw from "./heartwood.module.css";

/** The sky, as the Meadow's preview has it (art/places.tsx), and the scene's own light at each hour. */
const SKY: Record<Phase, [string, string]> = {
  day: ["#a8cad8", "#e8ecd6"],
  evening: ["#8f8cc4", "#f6c79f"],
  night: ["#1c2649", "#56658c"],
};
const TINT: Record<Phase, { color: string; opacity: number } | null> = {
  day: null,
  evening: { color: "#f4c9a4", opacity: 0.55 },
  night: { color: "#55639e", opacity: 0.85 },
};

/** Framed on the tree, 16:9: a sapling fills it as well as an ancient tree does. */
function frame(stage: HeartwoodStage) {
  const top = Math.max(0, TREE_ANCHORS[stage].crownTop - 40);
  const height = Math.min(GROVE_SCENE.height - top, TREE.base + 90 - top);
  const width = (height * 16) / 9;
  return `${TREE.cx - width / 2} ${top} ${width} ${height}`;
}

export function HeartwoodPreview({
  stage,
  milestones,
  phase,
  className,
}: {
  stage: HeartwoodStage;
  milestones: readonly HeartwoodMilestoneId[];
  phase: Phase;
  className?: string;
}) {
  const has = new Set(milestones);
  const features = groveFeatures(has, stage);
  const tint = TINT[phase];
  const id = `tj-heartwood-preview-${phase}`;
  return (
    <svg viewBox={frame(stage)} preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false" className={`${hw.still} ${className ?? ""}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={SKY[phase][0]} />
          <stop offset="1" stopColor={SKY[phase][1]} />
        </linearGradient>
        {/* The pond's water, as the Grove defines it. */}
        <linearGradient id="tj-grove-pond" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={WATER.light} />
          <stop offset="1" stopColor={WATER.deep} />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={GROVE_SCENE.width} height={GROVE_SCENE.height} fill={`url(#${id})`} />
      <rect x={0} y={GROVE_SCENE.horizon + 120} width={GROVE_SCENE.width} height={GROVE_SCENE.height} fill={GROUND.far} />
      <ellipse cx={TREE.cx} cy={TREE.base + 40} rx={760} ry={150} fill={GROUND.clearing} />
      {features.filter((f) => f.base < TREE.base).map((f) => <g key={f.id}>{f.node}</g>)}
      <HeartwoodTree stage={stage} has={has} />
      {features.filter((f) => f.base >= TREE.base).map((f) => <g key={f.id}>{f.node}</g>)}
      {tint ? (
        <rect x={0} y={0} width={GROVE_SCENE.width} height={GROVE_SCENE.height} fill={tint.color} opacity={tint.opacity} style={{ mixBlendMode: "multiply" }} />
      ) : null}
    </svg>
  );
}
