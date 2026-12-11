/**
 * The fireplace, in a 460 × 580 frame: a stone surround, a walnut mantel
 * dressed with an evergreen garland, warm lights and two candles, one
 * stocking for each of you, and a fire that moves. Decorative: aria-hidden.
 */
import type { CSSProperties } from "react";
import styles from "../christmas.module.css";
import { onCurve, r1, seeded } from "./random";

const vars = (value: Record<string, string>) => value as CSSProperties;

function build() {
  const rand = seeded(2512);
  const stones: { x: number; y: number; w: number; h: number; fill: string }[] = [];
  const fills = ["#5b4739", "#4f3e32", "#665141", "#55443a", "#5f4a3b"];
  let y = 184;
  let row = 0;
  while (y < 560) {
    const h = 34 + rand() * 10;
    let x = 22 - (row % 2) * 26;
    while (x < 438) {
      const w = 52 + rand() * 34;
      stones.push({
        x: r1(x),
        y: r1(y),
        w: r1(Math.min(w, 438 - x)),
        h: r1(h - 4),
        fill: fills[Math.floor(rand() * fills.length)],
      });
      x += w + 4;
    }
    y += h;
    row++;
  }

  // The garland: clusters of needles along a gentle swag across the mantel.
  const clusters: { x: number; y: number; r: number; rot: number; tone: string }[] = [];
  const berries: { x: number; y: number }[] = [];
  const lights: { x: number; y: number; delay: number }[] = [];
  const swags: [[number, number], [number, number], [number, number]][] = [
    [
      [-6, 150],
      [110, 196],
      [230, 152],
    ],
    [
      [230, 152],
      [350, 196],
      [466, 150],
    ],
  ];
  swags.forEach(([a, c, b]) => {
    for (let k = 0; k <= 16; k++) {
      const [x, py] = onCurve(a, c, b, k / 16);
      clusters.push({
        x: r1(x),
        y: r1(py),
        r: r1(13 + rand() * 7),
        rot: r1(rand() * 360),
        tone: rand() < 0.5 ? "#27442f" : "#335a3d",
      });
      if (rand() < 0.35) berries.push({ x: r1(x + (rand() - 0.5) * 14), y: r1(py + 6 + rand() * 6) });
      if (k % 2 === 0) lights.push({ x: r1(x), y: r1(py + 8), delay: r1(rand() * 3) });
    }
  });
  return { stones, clusters, berries, lights };
}

const FIRE = build();

/** An evergreen tuft: a few needle spokes around a centre. */
function Tuft({ x, y, r, rot, tone }: { x: number; y: number; r: number; rot: number; tone: string }) {
  const spokes = [0, 40, 80, 120, 160, 200, 240, 280, 320];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <circle r={r * 0.62} fill={tone} />
      {spokes.map((angle) => (
        <path
          key={angle}
          d={`M0,0L${r1(r)},0`}
          transform={`rotate(${angle})`}
          stroke={tone}
          strokeWidth={4}
          strokeLinecap="round"
        />
      ))}
    </g>
  );
}

function Stocking({ x, fill, cuff, pattern }: { x: number; fill: string; cuff: string; pattern?: "plaid" }) {
  return (
    <g transform={`translate(${x} 172)`}>
      <path d="M-2,-8 Q0,-14 2,-8" stroke="#b99657" strokeWidth={2} fill="none" />
      <path
        d="M-26,8 L26,8 L26,92 Q26,116 48,124 Q72,132 66,156 Q60,176 30,168 L-6,152 Q-26,142 -26,118 Z"
        fill={fill}
        stroke="#00000033"
        strokeWidth={1}
      />
      {pattern === "plaid" ? (
        <g stroke="#efe5d1" strokeOpacity={0.3} strokeWidth={2}>
          <path d="M-26,40 L26,40 M-26,70 L26,70 M-26,100 L30,100 M-6,124 L60,150" />
          <path d="M-10,8 L-10,140 M10,8 L10,150 M30,104 L30,166" />
        </g>
      ) : (
        <g fill="#efe5d1" opacity={0.55}>
          <circle cx={-10} cy={50} r={2.2} />
          <circle cx={12} cy={72} r={2.2} />
          <circle cx={-8} cy={100} r={2.2} />
          <circle cx={30} cy={140} r={2.2} />
          <circle cx={10} cy={124} r={2.2} />
        </g>
      )}
      <rect x={-31} y={0} width={62} height={26} rx={7} fill={cuff} />
      <path
        d="M-28,13 h56"
        stroke="#ffffff"
        strokeOpacity={0.4}
        strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray="1 7"
      />
    </g>
  );
}

function Candle({ x, height }: { x: number; height: number }) {
  return (
    <g transform={`translate(${x} ${150 - height})`}>
      <ellipse cx={0} cy={-14} rx={20} ry={26} fill="url(#tj-candle-halo)" className={styles.ember} />
      <rect x={-11} y={0} width={22} height={height} rx={3} fill="#efe5d1" />
      <rect x={-11} y={0} width={7} height={height} rx={3} fill="#ffffff" opacity={0.5} />
      <path d="M0,0 v-5" stroke="#3a2518" strokeWidth={1.5} />
      <path
        d="M0,-22 C5,-14 5,-8 0,-4 C-5,-8 -5,-14 0,-22 Z"
        fill="#ffd98a"
        className={styles.candle}
        style={vars({ "--fl-delay": `${x % 3}s` })}
      />
    </g>
  );
}

export function FireplaceDefs() {
  return (
    <defs>
      <radialGradient id="tj-firebox" cx="0.5" cy="0.95" r="0.9">
        <stop offset="0" stopColor="#ff9d48" stopOpacity="0.95" />
        <stop offset="0.35" stopColor="#b2471c" stopOpacity="0.75" />
        <stop offset="0.75" stopColor="#2a130a" />
        <stop offset="1" stopColor="#120a06" />
      </radialGradient>
      <radialGradient id="tj-fire-light">
        <stop offset="0" stopColor="#ffa24f" stopOpacity="0.5" />
        <stop offset="1" stopColor="#ffa24f" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="tj-candle-halo">
        <stop offset="0" stopColor="#ffe2a0" stopOpacity="0.8" />
        <stop offset="1" stopColor="#ffe2a0" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="tj-mantel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#6a452c" />
        <stop offset="1" stopColor="#3e2716" />
      </linearGradient>
    </defs>
  );
}

export function Fireplace({ transform, stockings }: { transform?: string; stockings: [string, string] | null }) {
  return (
    <g transform={transform} aria-hidden>
      {/* Light thrown into the room. */}
      <ellipse cx={230} cy={470} rx={520} ry={360} fill="url(#tj-fire-light)" className={styles.ember} />

      {/* Stone surround. */}
      <rect x={14} y={176} width={432} height={392} fill="#2b1f18" />
      {FIRE.stones.map((stone, i) => (
        <rect key={i} x={stone.x} y={stone.y} width={stone.w} height={stone.h} rx={5} fill={stone.fill} />
      ))}

      {/* The firebox. */}
      <path d="M112,548 L112,320 Q112,250 230,250 Q348,250 348,320 L348,548 Z" fill="#3a2a20" />
      <path d="M124,548 L124,324 Q124,264 230,264 Q336,264 336,324 L336,548 Z" fill="url(#tj-firebox)" />

      {/* Logs and fire. */}
      <ellipse cx={230} cy={530} rx={92} ry={16} fill="#ff8a3d" opacity={0.6} className={styles.ember} />
      <g>
        <path
          d="M230,520 C178,500 176,440 204,404 C204,436 214,446 224,452 C214,418 226,376 252,356 C246,394 262,412 272,430 C280,414 280,400 276,388 C304,420 302,494 230,520 Z"
          fill="#d9642a"
          className={styles.flame}
          style={vars({ "--fl-duration": "1.9s" })}
        />
        <path
          d="M230,518 C196,504 194,460 214,432 C216,456 226,462 234,466 C230,440 240,414 256,400 C254,430 266,446 272,462 C282,488 262,512 230,518 Z"
          fill="#f2a046"
          className={styles.flame}
          style={vars({ "--fl-duration": "1.4s", "--fl-delay": "-0.4s" })}
        />
        <path
          d="M230,516 C210,508 208,482 220,464 C224,478 232,482 238,484 C238,468 244,456 252,448 C254,468 262,478 262,492 C262,506 248,516 230,516 Z"
          fill="#ffd27f"
          className={styles.flame}
          style={vars({ "--fl-duration": "1.1s", "--fl-delay": "-0.8s" })}
        />
        <path
          d="M232,514 C222,510 220,498 226,490 C230,496 236,498 240,498 C242,504 240,512 232,514 Z"
          fill="#fff3cf"
          className={styles.flame}
          style={vars({ "--fl-duration": "0.9s" })}
        />
      </g>
      <rect x={150} y={516} width={160} height={20} rx={10} fill="#4a2c1a" transform="rotate(-6 230 526)" />
      <rect x={158} y={522} width={150} height={18} rx={9} fill="#5c3720" transform="rotate(7 230 530)" />
      <circle cx={162} cy={520} r={8} fill="#7a4a2a" />

      {/* Hearth. */}
      <rect x={-4} y={548} width={468} height={26} rx={3} fill="#4a3a30" />
      <rect x={-4} y={548} width={468} height={5} fill="#6a5545" />

      {/* Mantel. */}
      <rect x={-14} y={150} width={488} height={30} rx={3} fill="url(#tj-mantel)" />
      <rect x={-14} y={150} width={488} height={4} fill="#8a6142" />

      <Candle x={46} height={40} />
      <Candle x={74} height={26} />
      <Candle x={410} height={34} />

      {stockings ? (
        <>
          <Stocking x={140} fill="#7a2433" cuff={stockings[0]} />
          <Stocking x={318} fill="#27442f" cuff={stockings[1]} pattern="plaid" />
        </>
      ) : null}

      {/* Garland over everything on the mantel's edge. */}
      {FIRE.clusters.map((tuft, i) => (
        <Tuft key={i} {...tuft} />
      ))}
      {FIRE.berries.map((berry, i) => (
        <circle key={i} cx={berry.x} cy={berry.y} r={3.4} fill="#9b2d3d" />
      ))}
      {FIRE.lights.map((light, i) => (
        <g key={i}>
          <circle
            cx={light.x}
            cy={light.y}
            r={9}
            fill="url(#tj-bulb)"
            className={styles.twinkle}
            style={vars({ "--tw-delay": `${light.delay}s` })}
          />
          <circle cx={light.x} cy={light.y} r={2.2} fill="#fff6dc" />
        </g>
      ))}
    </g>
  );
}
