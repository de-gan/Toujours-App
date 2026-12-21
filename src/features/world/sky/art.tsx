/**
 * The sky's drawings, all SVG: one glyph per star look, the celestial
 * visitors, and the starfield behind everything. Glyphs are drawn around
 * (0, 0) at a size in screen pixels, so a star stays crisp at any zoom.
 *
 * Server-safe (no hooks): the starfield is a static background image.
 */
import type { CelestialId, ConstellationHue, StarStyle } from "../constants";

/** The line colour of each constellation hue (and its soft glow). */
export const HUES: Record<ConstellationHue, { line: string; glow: string }> = {
  gold: { line: "#e2c98a", glow: "#d8bb76" },
  silver: { line: "#d7deef", glow: "#a6b7d9" },
  rose: { line: "#efbcc7", glow: "#d98ea2" },
  dawn: { line: "#f2c79a", glow: "#e7a36b" },
  sea: { line: "#9fd9d3", glow: "#62b3b0" },
};

/** Each look's light: the core, and the glow around it. */
const LIGHT: Record<StarStyle, { core: string; glow: string }> = {
  ordinary: { core: "#fff8e8", glow: "url(#sky-glow-warm)" },
  binary: { core: "#f6f3ff", glow: "url(#sky-glow-cool)" },
  nova: { core: "#fffaf0", glow: "url(#sky-glow-warm)" },
  comet: { core: "#eef6ff", glow: "url(#sky-glow-cool)" },
  crowned: { core: "#fff4d6", glow: "url(#sky-glow-gold)" },
  moon: { core: "#f1f4ff", glow: "url(#sky-glow-cool)" },
  bloom: { core: "#fff1f3", glow: "url(#sky-glow-rose)" },
  aurora: { core: "#f0fffb", glow: "url(#sky-glow-aurora)" },
  heartwood: { core: "#fff6dc", glow: "url(#sky-glow-heartwood)" },
};

/** Gradients the glyphs refer to: render once per page, anywhere. */
export function SkyDefs() {
  return (
    <svg aria-hidden focusable="false" width="0" height="0" className="absolute">
      <defs>
        <radialGradient id="sky-glow-warm">
          <stop offset="0" stopColor="#ffe9b8" stopOpacity="0.75" />
          <stop offset="0.35" stopColor="#d8bb76" stopOpacity="0.28" />
          <stop offset="1" stopColor="#d8bb76" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sky-glow-gold">
          <stop offset="0" stopColor="#ffe3a0" stopOpacity="0.9" />
          <stop offset="0.4" stopColor="#d8bb76" stopOpacity="0.35" />
          <stop offset="1" stopColor="#d8bb76" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sky-glow-cool">
          <stop offset="0" stopColor="#e4ecff" stopOpacity="0.8" />
          <stop offset="0.4" stopColor="#a6b7d9" stopOpacity="0.3" />
          <stop offset="1" stopColor="#a6b7d9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sky-glow-rose">
          <stop offset="0" stopColor="#ffd9e1" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#d98ea2" stopOpacity="0.3" />
          <stop offset="1" stopColor="#d98ea2" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sky-glow-aurora">
          <stop offset="0" stopColor="#d7fff5" stopOpacity="0.85" />
          <stop offset="0.45" stopColor="#7fd3c0" stopOpacity="0.3" />
          <stop offset="0.75" stopColor="#8f7fd6" stopOpacity="0.14" />
          <stop offset="1" stopColor="#8f7fd6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sky-glow-heartwood">
          <stop offset="0" stopColor="#fff0c2" stopOpacity="0.9" />
          <stop offset="0.4" stopColor="#a9c98a" stopOpacity="0.32" />
          <stop offset="1" stopColor="#7fa86b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sky-comet-tail" x1="1" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#eef6ff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#a6b7d9" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** A four-pointed glint, `r` long. */
const sparkle = (r: number, w = 0.16) =>
  `M0,${-r}C${r * w},${-r * w} ${r * w},${-r * w} ${r},0C${r * w},${r * w} ${r * w},${r * w} 0,${r}C${-r * w},${r * w} ${-r * w},${r * w} ${-r},0C${-r * w},${-r * w} ${-r * w},${-r * w} 0,${-r}Z`;

/**
 * A star of this look, `size` pixels across its core (special stars are
 * drawn larger by the caller). `twinkle` is a class that animates the core.
 */
export function StarGlyph({ style, size, twinkle, delay }: { style: StarStyle; size: number; twinkle?: string; delay?: number }) {
  const light = LIGHT[style];
  const r = size / 2;
  const glow = <circle r={r * 4.2} fill={light.glow} />;
  const anim = twinkle ? { className: twinkle, style: { animationDelay: `${delay ?? 0}s` } } : {};
  switch (style) {
    case "binary":
      return (
        <g>
          {glow}
          <g {...anim}>
            <circle cx={-r * 0.75} cy={r * 0.2} r={r * 0.72} fill={light.core} />
            <circle cx={r * 0.85} cy={-r * 0.25} r={r * 0.5} fill="#ffe7c2" />
          </g>
          <ellipse rx={r * 2.2} ry={r * 0.9} fill="none" stroke="#c9d6f2" strokeOpacity={0.35} strokeWidth={0.8} transform="rotate(-18)" />
        </g>
      );
    case "nova":
      return (
        <g>
          {glow}
          <path d={sparkle(r * 3.6, 0.1)} fill={light.core} opacity={0.85} />
          <path d={sparkle(r * 2.2, 0.12)} fill={light.core} opacity={0.6} transform="rotate(45)" />
          <circle r={r * 0.9} fill={light.core} {...anim} />
        </g>
      );
    case "comet":
      return (
        <g>
          <path d={`M${r * 0.6},${-r * 0.5}L${-r * 7},${-r * 5.2}L${-r * 0.5},${r * 0.6}Z`} fill="url(#sky-comet-tail)" opacity={0.75} />
          {glow}
          <circle r={r} fill={light.core} {...anim} />
        </g>
      );
    case "crowned":
      return (
        <g>
          {glow}
          <circle r={r * 2.3} fill="none" stroke="#e8cf8f" strokeOpacity={0.7} strokeWidth={0.9} />
          <path d={sparkle(r * 3, 0.14)} fill={light.core} opacity={0.9} />
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} r={r * 0.22} cx={Math.sin((i - 2) * 0.42) * r * 2.3} cy={-Math.cos((i - 2) * 0.42) * r * 2.3} fill="#f6dc96" />
          ))}
          <circle r={r * 0.85} fill={light.core} {...anim} />
        </g>
      );
    case "moon":
      return (
        <g>
          {glow}
          <path
            d={`M${r * 0.2},${-r * 2.4}A${r * 2.4},${r * 2.4} 0 1 0 ${r * 2.2},${r * 0.9}A${r * 1.9},${r * 1.9} 0 1 1 ${r * 0.2},${-r * 2.4}Z`}
            fill="#dfe6fb"
            opacity={0.55}
          />
          <circle r={r * 0.9} fill={light.core} {...anim} />
        </g>
      );
    case "bloom":
      return (
        <g>
          {glow}
          {[0, 72, 144, 216, 288].map((angle) => (
            <ellipse key={angle} cy={-r * 1.35} rx={r * 0.62} ry={r * 1.15} fill="#f7c6d1" opacity={0.7} transform={`rotate(${angle})`} />
          ))}
          <circle r={r * 0.85} fill={light.core} {...anim} />
        </g>
      );
    case "aurora":
      return (
        <g>
          {glow}
          <path d={`M${-r * 3},${r * 0.6}Q0,${-r * 2.6} ${r * 3},${r * 0.6}`} fill="none" stroke="#8fe3cf" strokeOpacity={0.55} strokeWidth={1.2} />
          <path d={`M${-r * 2.4},${r * 1.4}Q0,${-r * 1.4} ${r * 2.4},${r * 1.4}`} fill="none" stroke="#a99be8" strokeOpacity={0.5} strokeWidth={1} />
          <circle r={r * 0.9} fill={light.core} {...anim} />
        </g>
      );
    case "heartwood":
      // A small crown of leaves around a warm light: the tree's own star.
      return (
        <g>
          {glow}
          {[-50, -25, 0, 25, 50].map((angle) => (
            <ellipse key={angle} cy={-r * 1.5} rx={r * 0.42} ry={r * 0.95} fill="#b9d49a" opacity={0.7} transform={`rotate(${angle})`} />
          ))}
          <path d={`M0,${r * 0.6}L0,${r * 2.2}`} stroke="#d8bb76" strokeOpacity={0.6} strokeWidth={1} />
          <circle r={r * 0.9} fill={light.core} {...anim} />
        </g>
      );
    default:
      return (
        <g>
          {glow}
          <path d={sparkle(r * 2.4)} fill={light.core} opacity={0.8} />
          <circle r={r * 0.7} fill={light.core} {...anim} />
        </g>
      );
  }
}

/** A star on its own, framed for lists and panels. */
export function StarPortrait({ style, special, className }: { style: StarStyle; special: boolean; className?: string }) {
  return (
    <svg viewBox="-24 -24 48 48" aria-hidden focusable="false" className={className}>
      <StarGlyph style={style} size={special ? 7 : 5} />
    </svg>
  );
}

/** Today's visitor, drawn around (0, 0), `size` pixels wide. */
export function CelestialGlyph({ id, size, className }: { id: CelestialId; size: number; className?: string }) {
  const s = size / 100;
  switch (id) {
    case "comet":
      return (
        <g transform={`scale(${s})`} className={className}>
          <path d="M18,-10L-62,-46L-58,-38L14,0Z" fill="url(#sky-comet-tail)" opacity={0.9} />
          <circle r={30} fill="url(#sky-glow-cool)" />
          <circle r={6} fill="#f2f7ff" />
        </g>
      );
    case "meteor-shower":
      return (
        <g transform={`scale(${s})`} className={className}>
          {[
            [-30, -20, 1],
            [5, -30, 0.8],
            [20, 10, 0.7],
            [-10, 22, 0.55],
          ].map(([x, y, o], i) => (
            <g key={i} transform={`translate(${x} ${y})`} opacity={o}>
              <path d="M0,0L-34,-18" stroke="#eef3ff" strokeWidth={2.2} strokeLinecap="round" />
              <circle r={2.6} fill="#ffffff" />
            </g>
          ))}
        </g>
      );
    case "moon-halo":
      return (
        <g transform={`scale(${s})`} className={className}>
          <circle r={46} fill="none" stroke="#dfe6fb" strokeOpacity={0.4} strokeWidth={5} />
          <circle r={38} fill="none" stroke="#f3e2b4" strokeOpacity={0.25} strokeWidth={2} />
          <circle r={18} fill="url(#sky-glow-cool)" />
          <circle r={11} fill="#eef1fb" />
          <circle r={2.6} cx={-3} cy={-2} fill="#cdd5ea" />
        </g>
      );
    case "nebula":
      return (
        <g transform={`scale(${s})`} className={className}>
          <ellipse rx={48} ry={26} fill="#8f7fd6" opacity={0.22} transform="rotate(-20)" />
          <ellipse cx={14} cy={6} rx={34} ry={20} fill="#d98ea2" opacity={0.2} transform="rotate(15)" />
          <ellipse cx={-12} cy={-4} rx={22} ry={14} fill="#a6b7d9" opacity={0.28} />
          {[
            [-8, -6],
            [12, 4],
            [2, 12],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={1.8} fill="#ffffff" opacity={0.9} />
          ))}
        </g>
      );
    case "aurora":
      return (
        <g transform={`scale(${s})`} className={className}>
          <path d="M-56,14C-30,-28 -6,18 18,-16C34,-38 46,-6 58,-22" fill="none" stroke="#8fe3cf" strokeOpacity={0.6} strokeWidth={9} strokeLinecap="round" />
          <path d="M-50,26C-24,-10 -2,30 22,0C38,-20 48,8 56,-4" fill="none" stroke="#a99be8" strokeOpacity={0.45} strokeWidth={6} strokeLinecap="round" />
        </g>
      );
    case "lost-star":
      return (
        <g transform={`scale(${s})`} className={className}>
          <circle r={34} fill="url(#sky-glow-gold)" />
          <path d={sparkle(26, 0.12)} fill="#fff4d6" />
          <path d={sparkle(12, 0.14)} fill="#fff4d6" opacity={0.7} transform="rotate(45)" />
        </g>
      );
  }
}

/** A deterministic scatter (the same sky on every render, server or client). */
function scatter(seed: number, count: number, width: number, height: number) {
  let state = seed;
  const next = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
  return Array.from({ length: count }, () => ({ x: next() * width, y: next() * height, r: next(), a: next() }));
}

function field(seed: number, count: number, size: number, maxR: number, minAlpha: number) {
  const dots = scatter(seed, count, size, size)
    .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(0.35 + p.r * maxR).toFixed(2)}" fill="#f4f1ff" fill-opacity="${(minAlpha + p.a * (1 - minAlpha)).toFixed(2)}"/>`)
    .join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${dots}</svg>`)}")`;
}

/** Two tiling starfields, far (small, faint) and near; the page moves them a little with the view. */
export const STARFIELD = {
  far: { image: field(7, 150, 520, 0.6, 0.18), size: 520 },
  near: { image: field(19, 34, 680, 1.1, 0.35), size: 680 },
};
