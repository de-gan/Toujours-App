/**
 * The sky over the Meadow, behind everything and wider than the scene:
 * three skies (day, evening, night) stacked and cross-faded by the frame's
 * data-phase (world.module.css), soft clouds that drift by day, and a moon
 * with stars by night. No state: rendered on the server.
 *
 * The night sky is drawn lighter than it looks: the night tint over the
 * whole scene (multiply) deepens it, and the moon and stars sit above that
 * tint, inside the scene (MoonAndStars), so they stay bright.
 */
import type { CSSProperties } from "react";
import styles from "./world.module.css";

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

/*
 * The stars are drawn in the scene's own units (1600 × 900) so they stay in
 * the open sky: never over the hills (which rise to about y 280) or over a
 * tall thing standing in front of the sky (the birch, the cottage, the
 * orchard, the oak). The field runs on past the scene on every side but the
 * bottom, for wide and tall screens.
 */
const FIELD = { x0: -800, y0: -450, width: 3200, height: 715 } as const;
const OCCLUDERS: readonly { x0: number; x1: number; y0: number }[] = [
  { x0: -10, x1: 135, y0: 50 }, // the birch
  { x0: 50, x1: 415, y0: 115 }, // the cottage and its chimney
  { x0: 525, x1: 815, y0: 205 }, // the orchard's trees
  { x0: 1120, x1: 1600, y0: 10 }, // the oak
];
const MOON = { x: 960, y: 180 } as const;

const rand = seeded(20261219);
const STARS = Array.from({ length: 460 }, () => ({
  x: Math.round(FIELD.x0 + rand() * FIELD.width),
  y: Math.round(FIELD.y0 + rand() * FIELD.height),
  r: rand() < 0.15 ? 2.6 : rand() < 0.5 ? 1.8 : 1.2,
  delay: Math.round(rand() * 60) / 10,
}))
  .filter((s) => !OCCLUDERS.some((o) => s.x >= o.x0 && s.x <= o.x1 && s.y >= o.y0))
  .filter((s) => Math.hypot(s.x - MOON.x, s.y - MOON.y) > 90)
  // Only a few twinkle, and only within the scene (animation budget).
  .map((s, i) => ({ ...s, twinkle: i % 10 === 0 && s.x >= 0 && s.x <= 1600 && s.y >= 0 }));

function Cloud({ className, style }: { className: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 200 70" className={className} style={style} aria-hidden focusable="false">
      <path d="M22,58C6,58 4,40 20,36C18,20 40,12 54,24C60,6 92,2 104,22C118,10 146,14 148,34C168,30 184,44 176,58Z" fill="#fbf8ef" opacity={0.92} />
      <path d="M22,58C14,58 10,52 14,46C40,52 140,52 176,50C180,54 178,58 176,58Z" fill="#e7e3d6" opacity={0.7} />
    </svg>
  );
}

export function MeadowSky() {
  return (
    <div aria-hidden className={styles.sky}>
      <div className={styles.skyDay} />
      <div className={styles.skyEvening} />
      <div className={styles.skyNight} />
      <div className={styles.clouds}>
        <Cloud className={styles.cloudA} />
        <Cloud className={styles.cloudB} />
        <Cloud className={styles.cloudC} />
      </div>
    </div>
  );
}

/**
 * The moon and the stars, inside the scene (they pan with it on phones and
 * sit behind its trees) but above the night tint, so they stay bright.
 */
export function MoonAndStars() {
  return (
    <div aria-hidden className={styles.moonAndStars}>
      <svg
        viewBox={`${FIELD.x0} ${FIELD.y0} ${FIELD.width} ${FIELD.height}`}
        preserveAspectRatio="none"
        className={styles.starfield}
        focusable="false"
      >
        {STARS.map((s, i) => (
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
      </svg>
      <svg viewBox="0 0 80 80" className={styles.moon} focusable="false">
        <defs>
          <radialGradient id="tj-world-moonglow">
            <stop offset="0.4" stopColor="#e9eefb" stopOpacity={0.4} />
            <stop offset="1" stopColor="#a6b7d9" stopOpacity={0} />
          </radialGradient>
        </defs>
        <circle cx={40} cy={40} r={40} fill="url(#tj-world-moonglow)" />
        <circle cx={40} cy={40} r={15} fill="#f4f1e6" />
        <circle cx={35} cy={36} r={3} fill="#dcd8ca" />
        <circle cx={45} cy={45} r={2.2} fill="#dcd8ca" />
        <circle cx={44} cy={33} r={1.4} fill="#dcd8ca" />
      </svg>
    </div>
  );
}
