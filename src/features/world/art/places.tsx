/**
 * The world map's three previews, small illustrated views of each place
 * (320 × 180). The Meadow follows the shared time of day; the Grove is
 * always a little after dusk, the Sanctuary always under the stars. A
 * place not open yet is drawn quieter, never hidden.
 */
import type { CottageColourId, LocationId, Phase } from "../constants";
import { COTTAGE_PAINTS } from "./looks";
import styles from "./places.module.css";

/** The flowers on the Meadow picture's beds: x, y, colour. */
const FLOWERS: [number, number, string][] = [
  [80, 126, "#d9536b"],
  [90, 124, "#f0b7c6"],
  [100, 126, "#f2d06b"],
  [108, 125, "#f6f1e7"],
  [202, 138, "#8b6cc4"],
  [214, 136, "#f0b7c6"],
  [226, 138, "#f6f1e7"],
  [238, 136, "#7fa3dc"],
  [248, 138, "#f2d06b"],
];

const MEADOW_SKY: Record<Phase, [string, string]> = {
  day: ["#cfe0d6", "#f1ecd8"],
  evening: ["#d9a98a", "#f2d9b2"],
  night: ["#1c2649", "#3b4579"],
};

function MeadowPreview({ phase, paint, flowers }: { phase: Phase; paint: CottageColourId | null; flowers: boolean }) {
  const [top, bottom] = MEADOW_SKY[phase];
  const colours = COTTAGE_PAINTS[paint ?? "original"];
  const night = phase === "night";
  const dim = phase === "day" ? 1 : phase === "evening" ? 0.85 : 0.55;
  return (
    <>
      <defs>
        <linearGradient id={`place-meadow-sky-${phase}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#place-meadow-sky-${phase})`} />
      {night ? (
        <g fill="#f4f1ff">
          {[
            [40, 22, 1.1],
            [92, 38, 0.8],
            [150, 18, 1],
            [208, 30, 0.7],
            [262, 16, 1.2],
            [288, 44, 0.8],
          ].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} opacity={0.8} />
          ))}
          <circle cx="262" cy="40" r="11" fill="#eef1fb" />
          <circle cx="258" cy="37" r="2.4" fill="#cdd5ea" />
        </g>
      ) : (
        <circle cx="262" cy="42" r="15" fill={phase === "day" ? "#f7ecc4" : "#f4c48e"} opacity={0.9} />
      )}
      <g opacity={dim}>
        <path d="M0 108C52 86 108 90 160 100C214 110 262 88 320 96V180H0Z" fill="#a9be98" />
        <path d="M0 126C60 112 120 120 178 128C236 136 280 118 320 122V180H0Z" fill="#7f9c78" />
        {/* the old oak */}
        <rect x="44" y="84" width="8" height="40" rx="3" fill="#6f5640" />
        <circle cx="48" cy="76" r="24" fill="#526d58" />
        <circle cx="34" cy="86" r="14" fill="#5f7c63" />
        <circle cx="64" cy="84" r="15" fill="#5a7660" />
        {/* the cottage */}
        <rect x="196" y="90" width="58" height="38" fill="#e6d8b8" />
        <path d="M190 92L225 66L260 92Z" fill="#b78d67" />
        <rect x="219" y="106" width="12" height="22" fill={colours.door} />
        <rect x="199" y="99" width="3" height="12" fill={colours.shutter} />
        <rect x="214" y="99" width="3" height="12" fill={colours.shutter} />
        <rect x="234" y="99" width="3" height="12" fill={colours.shutter} />
        <rect x="249" y="99" width="3" height="12" fill={colours.shutter} />
        <rect x="203" y="100" width="10" height="10" fill={night ? "#ffd98a" : "#b9cbbf"} />
        <rect x="238" y="100" width="10" height="10" fill={night ? "#ffd98a" : "#b9cbbf"} />
        {/* the pond */}
        <ellipse cx="128" cy="150" rx="44" ry="11" fill={night ? "#40507f" : "#8fb2b8"} />
        <ellipse cx="118" cy="148" rx="16" ry="2" fill="#ffffff" opacity={0.35} />
        {/* beds */}
        <rect x="74" y="128" width="40" height="10" rx="5" fill="#8a6a4f" />
        <rect x="196" y="140" width="56" height="10" rx="5" fill="#8a6a4f" />
        {(flowers ? FLOWERS : []).map(([x, y, c], i) => (
          <g key={i}>
            <path d={`M${x} ${Number(y) + 4}v-5`} stroke="#4f6b52" strokeWidth="1.2" />
            <circle cx={x} cy={Number(y) - 2} r="3" fill={String(c)} />
          </g>
        ))}
      </g>
      {night ? (
        <g fill="#f6e7a4">
          <circle cx="150" cy="120" r="1.4" />
          <circle cx="178" cy="132" r="1.2" />
          <circle cx="70" cy="112" r="1.2" />
        </g>
      ) : null}
    </>
  );
}

function GrovePreview() {
  return (
    <>
      <defs>
        <linearGradient id="place-grove-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17213f" />
          <stop offset="1" stopColor="#2b3d61" />
        </linearGradient>
        <radialGradient id="place-grove-glow">
          <stop offset="0" stopColor="#bfe6ff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#7fb8e6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="place-grove-moon">
          <stop offset="0" stopColor="#e4ecff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#a6b7d9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="180" fill="url(#place-grove-sky)" />
      <circle cx="160" cy="34" r="60" fill="url(#place-grove-moon)" />
      <circle cx="160" cy="34" r="12" fill="#eef1fb" />
      {/* far trees */}
      <g fill="#1d2c45">
        {[20, 70, 118, 202, 252, 300].map((x, i) => (
          <path key={x} d={`M${x} 140L${x - 22} 140L${x} ${54 + (i % 3) * 10}L${x + 22} 140Z`} />
        ))}
      </g>
      <path d="M0 136C70 128 130 140 190 134C250 128 290 136 320 132V180H0Z" fill="#1a2a2c" />
      {/* the stream, with moonlight on it */}
      <path d="M120 180C140 166 150 156 184 150C214 145 240 150 268 140" fill="none" stroke="#3e5d86" strokeWidth="9" strokeLinecap="round" />
      <path d="M150 162C162 156 176 152 196 150" fill="none" stroke="#a6b7d9" strokeWidth="1.4" strokeLinecap="round" opacity={0.7} />
      {/* near trunks and roots */}
      <g fill="#0f1a22">
        <path d="M30 180V70C30 60 44 60 44 70V180Z" />
        <path d="M24 180C30 170 36 166 40 160L46 166C44 172 40 176 38 180Z" />
        <path d="M282 180V60C282 50 298 50 298 60V180Z" />
        <path d="M60 180V96C60 90 68 90 68 96V180Z" />
      </g>
      {/* glowing mushrooms */}
      <g>
        <circle cx="86" cy="160" r="18" fill="url(#place-grove-glow)" className={styles.glow} />
        <path d="M80 164h4v-8h-4Z M88 166h3v-6h-3Z" fill="#d8e9f6" />
        <path d="M76 157a6 4 0 0 1 12 0Z M85 161a5 3.4 0 0 1 9 0Z" fill="#9fd8ff" />
        <circle cx="250" cy="158" r="16" fill="url(#place-grove-glow)" className={styles.glow} style={{ animationDelay: "-2.4s" }} />
        <path d="M247 162h3v-7h-3Z" fill="#d8e9f6" />
        <path d="M243 156a5.5 3.6 0 0 1 11 0Z" fill="#b2a3ec" />
      </g>
      {/* a moonstone on the stump */}
      <path d="M206 132h24v10h-24Z" fill="#2c2420" />
      <ellipse cx="218" cy="132" rx="12" ry="3" fill="#3d322b" />
      <ellipse cx="218" cy="129" rx="3.4" ry="2.6" fill="#dfe6fb" opacity={0.9} />
      {/* fireflies */}
      <g fill="#f6e7a4">
        {[
          [104, 118, 0],
          [136, 98, 1.2],
          [176, 112, 2.1],
          [226, 100, 0.6],
          [262, 120, 1.7],
          [70, 104, 2.8],
        ].map(([x, y, d], i) => (
          <circle key={i} cx={x} cy={y} r="1.6" className={styles.firefly} style={{ animationDelay: `-${d}s` }} />
        ))}
      </g>
    </>
  );
}

function SanctuaryPreview() {
  return (
    <>
      <defs>
        <linearGradient id="place-sanctuary-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#202b50" />
          <stop offset="0.75" stopColor="#4c4e8c" />
          <stop offset="1" stopColor="#6566a5" />
        </linearGradient>
        <radialGradient id="place-sanctuary-glow">
          <stop offset="0" stopColor="#ffe3a0" stopOpacity="0.7" />
          <stop offset="1" stopColor="#d8bb76" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="180" fill="url(#place-sanctuary-sky)" />
      <g fill="#f4f1ff">
        {[
          [24, 20, 1],
          [60, 46, 0.8],
          [96, 18, 1.3],
          [132, 52, 0.7],
          [180, 14, 0.9],
          [214, 40, 1.1],
          [252, 22, 0.8],
          [292, 52, 1.2],
          [300, 14, 0.7],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} className={i % 3 === 0 ? styles.twinkle : undefined} style={{ animationDelay: `-${i * 0.7}s` }} />
        ))}
      </g>
      {/* a small constellation */}
      <g stroke="#d8bb76" strokeOpacity={0.55} strokeWidth="0.8" fill="#ffe7b0">
        <path d="M228 66L248 54L270 62L284 46" fill="none" />
        <circle cx="228" cy="66" r="1.8" />
        <circle cx="248" cy="54" r="2.4" />
        <circle cx="270" cy="62" r="1.8" />
        <circle cx="284" cy="46" r="2" />
      </g>
      {/* the treetops far below */}
      <path d="M0 150C30 140 46 146 70 140C100 132 130 146 160 142C196 138 230 148 262 140C290 134 306 142 320 140V180H0Z" fill="#2a3a5c" />
      {/* the hill, the steps and the observatory */}
      <path d="M70 180C96 132 126 112 160 110C196 108 226 130 252 180Z" fill="#3b4a72" />
      <g fill="#a6b7d9" opacity={0.55}>
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={150 - i * 3} y={170 - i * 10} width={20 + i * 6} height="3" rx="1.5" />
        ))}
      </g>
      <circle cx="160" cy="98" r="40" fill="url(#place-sanctuary-glow)" />
      <rect x="138" y="94" width="44" height="22" fill="#e6d8b8" />
      <path d="M134 96a26 24 0 0 1 52 0Z" fill="#d8cfb9" />
      <path d="M157 73h6v23h-6Z" fill="#2b3256" />
      <path d="M162 76L184 60" stroke="#b78d67" strokeWidth="3.4" strokeLinecap="round" />
      <rect x="155" y="102" width="10" height="14" rx="5" fill="#ffd98a" />
      {/* the celestial garden */}
      <g fill="#ffe7b0" opacity={0.85}>
        <circle cx="124" cy="122" r="1.8" />
        <circle cx="198" cy="124" r="1.8" />
        <circle cx="132" cy="128" r="1.4" />
      </g>
    </>
  );
}

export function PlacePreview({
  id,
  phase,
  locked,
  paint = null,
  flowers = true,
  className,
}: {
  id: LocationId;
  phase: Phase;
  locked: boolean;
  /** The cottage's colours, in the Meadow. */
  paint?: CottageColourId | null;
  /** The Meadow's beds in bloom (a place's picture); off where real plants are drawn over it. */
  flowers?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false" className={className}>
      <g className={locked ? styles.locked : undefined}>
        {id === "meadow" ? <MeadowPreview phase={phase} paint={paint} flowers={flowers} /> : id === "grove" ? <GrovePreview /> : <SanctuaryPreview />}
      </g>
    </svg>
  );
}
