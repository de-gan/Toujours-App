/**
 * The Christmas tree, drawn in a 600 × 720 frame (star at the top centre,
 * trunk at the bottom). Seven layered tiers of foliage lit from the left
 * (the fire), a champagne ribbon, warm lights that twinkle, gold, burgundy
 * and ivory ornaments, and a glowing star. Purely decorative: aria-hidden.
 */
import type { CSSProperties } from "react";
import styles from "../christmas.module.css";
import { onCurve, r1, seeded } from "./random";

const CX = 300;

type Tier = { top: number; bottom: number; half: number };

const TIERS: Tier[] = [
  { top: 46, bottom: 150, half: 66 },
  { top: 88, bottom: 228, half: 108 },
  { top: 146, bottom: 314, half: 148 },
  { top: 212, bottom: 404, half: 188 },
  { top: 290, bottom: 494, half: 224 },
  { top: 370, bottom: 584, half: 258 },
  { top: 452, bottom: 666, half: 290 },
];

/** A tier's silhouette: jagged sides and drooping branch tips along the bottom. */
function tierPath(tier: Tier, rand: () => number): string {
  const { top, bottom, half } = tier;
  const points: [number, number][] = [[CX, top]];
  const steps = 5;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const out = s % 2 === 1 ? 9 + rand() * 8 : -3;
    points.push([CX + half * t + out * t, top + (bottom - top) * t - (s % 2 === 1 ? 4 : -6)]);
  }
  const tips = Math.max(3, Math.round(half / 34));
  for (let k = 1; k < tips; k++) {
    const x = CX + half - (2 * half * k) / tips;
    const valley = x + half / tips;
    points.push([valley, bottom - 14 - rand() * 10]);
    points.push([x + (rand() - 0.5) * 8, bottom + 4 + rand() * 12]);
  }
  points.push([CX - half + half / tips, bottom - 14 - rand() * 10]);
  for (let s = steps; s >= 1; s--) {
    const t = s / steps;
    const out = s % 2 === 1 ? 9 + rand() * 8 : -3;
    points.push([CX - half * t - out * t, top + (bottom - top) * t - (s % 2 === 1 ? 4 : -6)]);
  }
  return `M${points.map(([x, y]) => `${r1(x)},${r1(y)}`).join("L")}Z`;
}

/** Short needle strokes along a tier's lower edge, for texture. */
function sprigs(tier: Tier, rand: () => number, count: number): string {
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = 0.25 + rand() * 0.72;
    const side = rand() < 0.5 ? -1 : 1;
    const y = tier.top + (tier.bottom - tier.top) * t;
    const x = CX + side * tier.half * t * (0.15 + rand() * 0.75);
    const len = 10 + rand() * 12;
    const lean = side * (4 + rand() * 6);
    parts.push(`M${r1(x)},${r1(y)}l${r1(lean)},${r1(len)}M${r1(x)},${r1(y + 2)}l${r1(-lean * 0.6)},${r1(len * 0.85)}`);
  }
  return parts.join("");
}

type Ornament = { x: number; y: number; r: number; tone: "gold" | "burgundy" | "ivory"; glow: boolean };
type Bulb = { x: number; y: number; delay: number; duration: number };

function build() {
  const rand = seeded(1224);
  const tiers = TIERS.map((tier) => ({
    ...tier,
    path: tierPath(tier, rand),
    sprigs: sprigs(tier, rand, 14 + tier.half / 10),
  }));

  // Light strings: gentle swoops across each tier, alternating direction.
  const bulbs: Bulb[] = [];
  TIERS.slice(1).forEach((tier, i) => {
    const y = tier.top + (tier.bottom - tier.top) * 0.62;
    const half = tier.half * 0.82;
    const lift = i % 2 === 0 ? 18 : -10;
    const from: [number, number] = [CX - half, y - lift];
    const to: [number, number] = [CX + half, y + lift];
    const control: [number, number] = [CX, y + 34];
    const count = Math.round(half / 15);
    for (let k = 0; k <= count; k++) {
      const [x, by] = onCurve(from, control, to, k / count);
      bulbs.push({ x: r1(x), y: r1(by), delay: r1(rand() * 4), duration: r1(2.4 + rand() * 2.6) });
    }
  });

  // Ornaments hang near the tips of each tier.
  const ornaments: Ornament[] = [];
  const tones: Ornament["tone"][] = ["gold", "burgundy", "gold", "ivory", "burgundy", "gold"];
  TIERS.forEach((tier, i) => {
    const count = 2 + Math.round(tier.half / 70);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5 + (rand() - 0.5) * 0.4) / count;
      const x = CX - tier.half * 0.86 + tier.half * 1.72 * t;
      const y = tier.bottom - 30 - rand() * (tier.bottom - tier.top) * 0.35;
      ornaments.push({
        x: r1(x),
        y: r1(y),
        r: r1(i < 2 ? 7 + rand() * 3 : 9 + rand() * 6),
        tone: tones[(i + k) % tones.length],
        glow: rand() < 0.16,
      });
    }
  });

  // The ribbon: three champagne swoops spiralling down.
  const ribbons = [2, 4, 6].map((index, i) => {
    const tier = TIERS[index];
    const y = tier.top + (tier.bottom - tier.top) * 0.42;
    const half = tier.half * 0.9;
    const a: [number, number] = i % 2 === 0 ? [CX - half, y - 30] : [CX + half, y - 30];
    const b: [number, number] = i % 2 === 0 ? [CX + half, y + 26] : [CX - half, y + 26];
    return `M${r1(a[0])},${r1(a[1])}Q${CX},${r1(y + 48)} ${r1(b[0])},${r1(b[1])}`;
  });

  return { tiers, bulbs, ornaments, ribbons };
}

const TREE = build();

const STAR = (() => {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 30 : 12.5;
    points.push(`${r1(CX + radius * Math.cos(angle))},${r1(34 + radius * Math.sin(angle))}`);
  }
  return `M${points.join("L")}Z`;
})();

const ORNAMENT_FILL = { gold: "url(#tj-orn-gold)", burgundy: "url(#tj-orn-burgundy)", ivory: "url(#tj-orn-ivory)" };

/** Gradients shared by the tree; render once per page inside an <svg>. */
export function TreeDefs() {
  return (
    <defs>
      <linearGradient id="tj-foliage" x1="0" y1="0" x2="1" y2="0.3">
        <stop offset="0" stopColor="#47704f" />
        <stop offset="0.38" stopColor="#2d4f36" />
        <stop offset="0.78" stopColor="#1f3a28" />
        <stop offset="1" stopColor="#16291d" />
      </linearGradient>
      <radialGradient id="tj-orn-gold" cx="0.35" cy="0.3" r="0.75">
        <stop offset="0" stopColor="#fbe9bd" />
        <stop offset="0.45" stopColor="#d8b56d" />
        <stop offset="1" stopColor="#8d6a2c" />
      </radialGradient>
      <radialGradient id="tj-orn-burgundy" cx="0.35" cy="0.3" r="0.75">
        <stop offset="0" stopColor="#c9667a" />
        <stop offset="0.5" stopColor="#7a2433" />
        <stop offset="1" stopColor="#3f0f19" />
      </radialGradient>
      <radialGradient id="tj-orn-ivory" cx="0.35" cy="0.3" r="0.75">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.5" stopColor="#efe5d1" />
        <stop offset="1" stopColor="#a8987a" />
      </radialGradient>
      <radialGradient id="tj-bulb">
        <stop offset="0" stopColor="#fff4d6" stopOpacity="1" />
        <stop offset="0.35" stopColor="#ffd58a" stopOpacity="0.75" />
        <stop offset="1" stopColor="#ffb84d" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="tj-star-halo">
        <stop offset="0" stopColor="#fff1c9" stopOpacity="0.9" />
        <stop offset="0.4" stopColor="#ffd58a" stopOpacity="0.35" />
        <stop offset="1" stopColor="#ffd58a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="tj-star" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff3cf" />
        <stop offset="1" stopColor="#d2a24f" />
      </linearGradient>
      <radialGradient id="tj-tree-glow">
        <stop offset="0" stopColor="#ffcf7d" stopOpacity="0.32" />
        <stop offset="1" stopColor="#ffcf7d" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

export function Tree({ transform, lights = true }: { transform?: string; lights?: boolean }) {
  return (
    <g transform={transform} aria-hidden>
      {/* Warm light the tree casts on the room. */}
      <ellipse cx={CX} cy={380} rx={420} ry={420} fill="url(#tj-tree-glow)" />
      <rect x={CX - 22} y={640} width={44} height={70} rx={4} fill="#3a2518" />
      <rect x={CX - 22} y={640} width={14} height={70} fill="#4a3020" />

      {TREE.tiers
        .slice()
        .reverse()
        .map((tier, i) => (
          <g key={i}>
            <path d={tier.path} transform="translate(0 9)" fill="#0d1a12" opacity={0.55} />
            <path d={tier.path} fill="url(#tj-foliage)" stroke="#1f3a28" strokeWidth={2} strokeLinejoin="round" />
            <path
              d={tier.sprigs}
              stroke="#5d8a63"
              strokeOpacity={0.55}
              strokeWidth={1.6}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        ))}

      {TREE.ribbons.map((d, i) => (
        <g key={i}>
          <path d={d} stroke="#a8853f" strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.85} />
          <path d={d} stroke="#ecd394" strokeWidth={2.5} fill="none" strokeLinecap="round" opacity={0.9} />
        </g>
      ))}

      {TREE.ornaments.map((o, i) => (
        <g key={i}>
          {o.glow ? (
            <circle
              cx={o.x}
              cy={o.y}
              r={o.r * 2.4}
              fill="url(#tj-bulb)"
              className={styles.glow}
              style={{ "--tw-delay": `${(i % 5) * 1.1}s` } as CSSProperties}
            />
          ) : null}
          <rect x={o.x - 2.6} y={o.y - o.r - 3.5} width={5.2} height={4.5} rx={1} fill="#b99657" />
          <circle cx={o.x} cy={o.y} r={o.r} fill={ORNAMENT_FILL[o.tone]} />
          <ellipse
            cx={o.x - o.r * 0.35}
            cy={o.y - o.r * 0.4}
            rx={o.r * 0.28}
            ry={o.r * 0.18}
            fill="#fff"
            opacity={0.55}
          />
        </g>
      ))}

      {lights
        ? TREE.bulbs.map((bulb, i) => (
            <g key={i}>
              <circle
                cx={bulb.x}
                cy={bulb.y}
                r={11}
                fill="url(#tj-bulb)"
                className={styles.twinkle}
                style={{ "--tw-delay": `${bulb.delay}s`, "--tw-duration": `${bulb.duration}s` } as CSSProperties}
              />
              <circle cx={bulb.x} cy={bulb.y} r={2.6} fill="#fff6dc" />
            </g>
          ))
        : null}

      <circle cx={CX} cy={34} r={70} fill="url(#tj-star-halo)" className={styles.glow} />
      <path d={STAR} fill="url(#tj-star)" stroke="#b48f4c" strokeWidth={1.2} strokeLinejoin="round" />
    </g>
  );
}
