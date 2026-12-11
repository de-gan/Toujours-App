/**
 * A window onto a snowy night, in a 340 × 470 frame: hills and pines under
 * falling snow, an evergreen swag on the frame, snow on the sill.
 * Decorative: aria-hidden.
 */
import type { CSSProperties } from "react";
import styles from "../christmas.module.css";
import { r1, seeded } from "./random";

const vars = (value: Record<string, string>) => value as CSSProperties;

function flakes(seed: number, count: number, size: [number, number]) {
  const rand = seeded(seed);
  return Array.from({ length: count }, () => ({
    x: r1(rand() * 340),
    y: r1(rand() * 460),
    r: r1(size[0] + rand() * (size[1] - size[0])),
  }));
}

const NEAR = flakes(31, 46, [1.6, 3]);
const FAR = flakes(77, 70, [0.8, 1.6]);

const PINES = [
  { x: 40, base: 384, h: 70 },
  { x: 72, base: 392, h: 54 },
  { x: 250, base: 378, h: 84 },
  { x: 288, base: 388, h: 62 },
  { x: 160, base: 356, h: 40 },
  { x: 186, base: 352, h: 32 },
];

function Snow({ dots, className, distance }: { dots: typeof NEAR; className: string; distance: number }) {
  // Two copies, one above the other, so the drift loops without a seam.
  return (
    <g className={className} style={vars({ "--sn-distance": `${distance}px` })}>
      {[0, -distance].map((offset) => (
        <g key={offset} transform={`translate(0 ${offset})`}>
          {dots.map((dot, i) => (
            <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill="#f6f4ef" />
          ))}
        </g>
      ))}
    </g>
  );
}

export function WindowDefs() {
  return (
    <defs>
      <linearGradient id="tj-night" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#141d25" />
        <stop offset="0.6" stopColor="#22323d" />
        <stop offset="1" stopColor="#3a4c57" />
      </linearGradient>
      <linearGradient id="tj-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.07" />
        <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
      </linearGradient>
      <clipPath id="tj-window-glass">
        <rect x={22} y={22} width={296} height={398} rx={2} />
      </clipPath>
    </defs>
  );
}

export function Window({ transform }: { transform?: string }) {
  return (
    <g transform={transform} aria-hidden>
      <rect x={0} y={0} width={340} height={444} rx={4} fill="#4a2f1e" />
      <g clipPath="url(#tj-window-glass)">
        <rect x={22} y={22} width={296} height={398} fill="url(#tj-night)" />
        <circle cx={250} cy={90} r={46} fill="#f6f1e2" opacity={0.08} />
        <Snow dots={FAR} className={styles.snowFar} distance={460} />
        <path d="M22,346 Q110,300 190,330 Q260,354 318,322 L318,420 L22,420 Z" fill="#c9d3d8" />
        {PINES.map((pine, i) => (
          <path
            key={i}
            d={`M${pine.x},${pine.base - pine.h} L${pine.x + pine.h * 0.32},${pine.base} L${pine.x - pine.h * 0.32},${pine.base} Z`}
            fill="#16222a"
          />
        ))}
        <path d="M22,388 Q140,360 230,380 Q290,392 318,378 L318,420 L22,420 Z" fill="#e8ecec" />
        <Snow dots={NEAR} className={styles.snowNear} distance={460} />
        <rect x={22} y={22} width={296} height={398} fill="url(#tj-glass)" />
        <path d="M22,420 Q60,400 110,408 Q170,398 230,410 Q280,402 318,414 L318,420 Z" fill="#f6f4ef" />
      </g>
      {/* Mullions. */}
      <rect x={165} y={22} width={10} height={398} fill="#4a2f1e" />
      <rect x={22} y={152} width={296} height={9} fill="#4a2f1e" />
      <rect x={22} y={286} width={296} height={9} fill="#4a2f1e" />
      {/* Sill. */}
      <rect x={-14} y={432} width={368} height={22} rx={3} fill="#5c3b25" />
      <rect x={-14} y={432} width={368} height={4} fill="#7d5434" />
      {/* Swag and bow. */}
      <path d="M-6,6 Q86,64 170,14 Q254,64 346,6" stroke="#27442f" strokeWidth={16} fill="none" strokeLinecap="round" />
      <path
        d="M-6,6 Q86,64 170,14 Q254,64 346,6"
        stroke="#3d5e44"
        strokeWidth={7}
        fill="none"
        strokeLinecap="round"
        strokeDasharray="2 9"
      />
      <g transform="translate(170 16)">
        <path d="M0,0 C-22,-18 -34,2 -6,6 Z M0,0 C22,-18 34,2 6,6 Z" fill="#7a2433" />
        <path d="M-3,4 L-14,34 M3,4 L14,34" stroke="#7a2433" strokeWidth={6} strokeLinecap="round" />
        <circle r={5} fill="#5c1a26" />
      </g>
    </g>
  );
}
