/**
 * The Grove's moon and stars, above the night tint (like the Meadow's,
 * art/sky.tsx), in scene units. A star is drawn only where the sky is open:
 * not behind the woods either side, not below the far wood's tops, and not
 * behind the Heartwood's crown, which closes more of the sky as it grows.
 * No hooks: the Grove draws it for the stage it is at.
 */
import type { CSSProperties } from "react";
import type { HeartwoodStage } from "../../constants";
import { TREE_ANCHORS } from "../../scene/heartwood";
import styles from "../world.module.css";
import { GLOW } from "./looks";

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same field as the Meadow's: past the scene on every side but the bottom. */
const FIELD = { x0: -800, y0: -450, width: 3200, height: 740 } as const;
/** In the gap between the right-hand woods and the crown, open at every stage. */
export const GROVE_MOON = { x: 1180, y: 44 } as const;

const OCCLUDERS: readonly { x0: number; x1: number; y0: number }[] = [
  { x0: -800, x1: 430, y0: 30 }, // the woods on the left
  { x0: 1180, x1: 2400, y0: 110 }, // the woods on the right
  { x0: -800, x1: 2400, y0: 290 }, // the far wood
];

const rand = seeded(20261220);
const FIELD_STARS = Array.from({ length: 420 }, () => ({
  x: Math.round(FIELD.x0 + rand() * FIELD.width),
  y: Math.round(FIELD.y0 + rand() * FIELD.height),
  r: rand() < 0.15 ? 2.6 : rand() < 0.5 ? 1.8 : 1.2,
  delay: Math.round(rand() * 60) / 10,
}))
  .filter((s) => !OCCLUDERS.some((o) => s.x >= o.x0 && s.x <= o.x1 && s.y >= o.y0))
  .filter((s) => Math.hypot(s.x - GROVE_MOON.x, s.y - GROVE_MOON.y) > 70);

/** The stars open at this stage: none behind its crown (with a little margin for its clumps). */
export function starsFor(stage: HeartwoodStage) {
  const { cx, cy, rx, ry } = TREE_ANCHORS[stage].crown;
  return FIELD_STARS.filter((s) => ((s.x - cx) / (rx + 40)) ** 2 + ((s.y - cy) / (ry + 50)) ** 2 > 1).map((s, i) => ({
    ...s,
    twinkle: i % 10 === 0 && s.x >= 0 && s.x <= 1600 && s.y >= 0,
  }));
}

export function GroveMoonAndStars({ stage }: { stage: HeartwoodStage }) {
  const stars = starsFor(stage);
  return (
    <div aria-hidden className={styles.moonAndStars}>
      <svg viewBox={`${FIELD.x0} ${FIELD.y0} ${FIELD.width} ${FIELD.height}`} preserveAspectRatio="none" className={styles.starfield} style={{ height: `${(FIELD.height / 900) * 100}%` }} focusable="false">
        {stars.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill="#fff8e6"
            className={s.twinkle ? styles.twinkle : undefined}
            style={s.twinkle ? ({ "--delay": `${s.delay}s` } as CSSProperties) : undefined}
          />
        ))}
        <defs>
          <radialGradient id="tj-grove-moonglow">
            <stop offset="0.35" stopColor={GLOW.moon} stopOpacity={0.45} />
            <stop offset="1" stopColor="#a6b7d9" stopOpacity={0} />
          </radialGradient>
        </defs>
        <circle cx={GROVE_MOON.x} cy={GROVE_MOON.y} r={58} fill="url(#tj-grove-moonglow)" />
        <circle cx={GROVE_MOON.x} cy={GROVE_MOON.y} r={20} fill="#f4f1e6" />
        <circle cx={GROVE_MOON.x - 6} cy={GROVE_MOON.y - 5} r={4} fill="#dcd8ca" />
        <circle cx={GROVE_MOON.x + 6} cy={GROVE_MOON.y + 6} r={3} fill="#dcd8ca" />
      </svg>
    </div>
  );
}
