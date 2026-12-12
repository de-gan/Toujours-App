/**
 * Stickers: small paper things to decorate the board with. Flat, a little
 * worn, in Toujours' palette. Drawn as SVG so they stay crisp at any zoom.
 * Tintable stickers take the colour chosen in the toolbar.
 */
import { memo, useId } from "react";
import type { StickerKey } from "../constants";

type Art = { width: number; height: number; color?: string };

/** Natural size (board units) and default colour of each sticker. */
export const STICKER_ART: Record<StickerKey, Art> = {
  tape: { width: 230, height: 62, color: "#e9c3b8" },
  pin: { width: 56, height: 78, color: "#a8323e" },
  stamp: { width: 128, height: 156, color: "#8da38a" },
  key: { width: 170, height: 72, color: "#b38a45" },
  flower: { width: 120, height: 170 },
  heart: { width: 120, height: 110, color: "#c46f7c" },
  ticket: { width: 210, height: 96 },
  envelope: { width: 168, height: 116 },
  moon: { width: 120, height: 120 },
  plane: { width: 170, height: 110 },
};

const CHALK = "#fbf8f2";
const INK = "#2b2724";

function Tape({ color, id }: { color: string; id: string }) {
  return (
    <>
      <defs>
        <pattern id={`${id}-p`} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="6" height="14" fill="#ffffff" opacity="0.22" />
        </pattern>
      </defs>
      <path
        d="M6 6 L12 2 L18 7 L24 3 L224 4 L228 10 L224 17 L229 24 L224 31 L229 38 L224 45 L228 52 L224 58 L18 59 L12 55 L6 60 L2 53 L6 46 L1 38 L6 31 L1 24 L6 17 L2 10 Z"
        fill={color}
        opacity="0.82"
      />
      <path
        d="M6 6 L12 2 L18 7 L24 3 L224 4 L228 10 L224 17 L229 24 L224 31 L229 38 L224 45 L228 52 L224 58 L18 59 L12 55 L6 60 L2 53 L6 46 L1 38 L6 31 L1 24 L6 17 L2 10 Z"
        fill={`url(#${id}-p)`}
      />
    </>
  );
}

function Pin({ color }: { color: string }) {
  return (
    <>
      <ellipse cx="33" cy="72" rx="9" ry="3" fill="#000" opacity="0.18" />
      <path d="M28 38 L32 72" stroke="#8b8680" strokeWidth="3" strokeLinecap="round" />
      <path d="M17 30 C17 40 39 40 39 30 L36 22 L20 22 Z" fill={color} />
      <path d="M20 22 C20 26 36 26 36 22" fill="#000" opacity="0.15" />
      <ellipse cx="28" cy="17" rx="17" ry="13" fill={color} />
      <ellipse cx="22" cy="12" rx="6" ry="4" fill="#fff" opacity="0.45" />
    </>
  );
}

function Stamp({ color, id }: { color: string; id: string }) {
  const holes: [number, number][] = [];
  for (let x = 8; x <= 120; x += 12) holes.push([x, 0], [x, 156]);
  for (let y = 10; y <= 150; y += 12) holes.push([0, y], [128, y]);
  return (
    <>
      <defs>
        <mask id={`${id}-m`}>
          <rect width="128" height="156" fill="#fff" />
          {holes.map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.5" fill="#000" />
          ))}
        </mask>
      </defs>
      <rect width="128" height="156" fill={CHALK} mask={`url(#${id}-m)`} />
      <rect x="13" y="13" width="102" height="130" fill={color} />
      <path
        d="M64 112 C46 99 36 89 37 77 C38 66 52 62 64 74 C76 62 90 66 91 77 C92 89 82 99 64 112 Z"
        fill={CHALK}
        opacity="0.92"
      />
      <path d="M24 34 C36 28 48 40 60 34 C72 28 84 40 96 34" fill="none" stroke={CHALK} strokeWidth="2.4" opacity="0.6" />
      <path d="M24 44 C36 38 48 50 60 44 C72 38 84 50 96 44" fill="none" stroke={CHALK} strokeWidth="2.4" opacity="0.6" />
      <circle cx="98" cy="128" r="6" fill="none" stroke={CHALK} strokeWidth="2" opacity="0.7" />
    </>
  );
}

function Key({ color }: { color: string }) {
  return (
    <>
      <circle cx="36" cy="36" r="27" fill="none" stroke={color} strokeWidth="9" />
      <circle cx="36" cy="36" r="9" fill="none" stroke={color} strokeWidth="5" />
      <path d="M62 36 H162" stroke={color} strokeWidth="9" strokeLinecap="round" />
      <path d="M128 36 V58 H140 V36 M146 36 V52 H156 V36" fill={color} stroke={color} strokeWidth="6" strokeLinejoin="round" />
      <path d="M66 32 H158" stroke="#fff" strokeWidth="2" opacity="0.35" strokeLinecap="round" />
      <path d="M17 26 A21 21 0 0 1 36 14" stroke="#fff" strokeWidth="3" opacity="0.35" fill="none" strokeLinecap="round" />
    </>
  );
}

function Flower() {
  return (
    <>
      <path d="M62 166 C60 130 58 100 62 62" fill="none" stroke="#6f8467" strokeWidth="4" strokeLinecap="round" />
      <path d="M61 128 C42 122 32 108 30 92 C46 96 58 108 61 128 Z" fill="#8da38a" />
      <path d="M61 112 C78 104 90 92 94 76 C78 80 66 92 61 112 Z" fill="#9fb39a" />
      <path d="M60 144 C72 140 80 132 84 122 C72 124 64 132 60 144 Z" fill="#8da38a" />
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse
          key={angle}
          cx="62"
          cy="34"
          rx="13"
          ry="21"
          fill="#e3a7ae"
          transform={`rotate(${angle} 62 50) translate(0 -2)`}
          opacity="0.95"
        />
      ))}
      <circle cx="62" cy="50" r="10" fill="#d9a64e" />
      <circle cx="59" cy="47" r="3" fill="#fff" opacity="0.4" />
    </>
  );
}

function PaperHeart({ color }: { color: string }) {
  return (
    <>
      <path
        d="M60 106 C26 84 4 64 5 38 C6 14 34 0 60 24 C86 0 114 14 115 38 C116 64 94 84 60 106 Z"
        fill={CHALK}
      />
      <path d="M60 96 C32 78 14 62 15 40 C16 22 38 12 60 32 C82 12 104 22 105 40 C106 62 88 78 60 96 Z" fill={color} />
      <path d="M30 34 C34 26 42 24 48 28" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.4" fill="none" />
    </>
  );
}

function Ticket({ id }: { id: string }) {
  return (
    <>
      <defs>
        <mask id={`${id}-t`}>
          <rect width="210" height="96" rx="6" fill="#fff" />
          <circle cx="0" cy="48" r="13" fill="#000" />
          <circle cx="210" cy="48" r="13" fill="#000" />
          <circle cx="150" cy="0" r="7" fill="#000" />
          <circle cx="150" cy="96" r="7" fill="#000" />
        </mask>
      </defs>
      <rect width="210" height="96" fill="#ecd8a4" mask={`url(#${id}-t)`} />
      <path d="M150 10 V86" stroke="#9c7b3e" strokeWidth="2.5" strokeDasharray="5 6" opacity="0.7" />
      <rect x="24" y="18" width="110" height="60" rx="3" fill="none" stroke="#9c7b3e" strokeWidth="2" opacity="0.6" />
      <path d="M48 48 L58 46 L62 36 L66 46 L76 48 L66 50 L62 60 L58 50 Z" fill="#9c7b3e" opacity="0.75" />
      <path d="M86 40 H120 M86 50 H114 M86 60 H106" stroke="#9c7b3e" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
      <path d="M168 34 V62 M176 34 V62 M182 34 V62 M190 34 V62" stroke="#9c7b3e" strokeWidth="3" opacity="0.55" />
    </>
  );
}

function Envelope() {
  return (
    <>
      <rect x="4" y="8" width="160" height="104" rx="3" fill="#f3ead9" />
      <path d="M4 112 L70 58 M164 112 L98 58" stroke="#d6c7ac" strokeWidth="2" fill="none" />
      <path d="M4 11 L84 70 L164 11" fill="#ebdfc7" stroke="#d6c7ac" strokeWidth="2" strokeLinejoin="round" />
      <path
        d="M84 82 C74 75 68 69 69 62 C70 56 78 54 84 61 C90 54 98 56 99 62 C100 69 94 75 84 82 Z"
        fill="#c46f7c"
      />
    </>
  );
}

function Moon() {
  return (
    <>
      <path d="M70 12 C44 16 26 40 30 66 C34 92 60 110 88 104 C64 100 48 78 52 54 C55 34 66 20 70 12 Z" fill="#d8b56a" />
      <path d="M62 24 C48 34 42 50 44 66" stroke="#fff" strokeWidth="3" opacity="0.35" fill="none" strokeLinecap="round" />
      <path d="M94 26 L97 35 L106 38 L97 41 L94 50 L91 41 L82 38 L91 35 Z" fill="#d8b56a" />
      <path d="M100 66 L102 71 L107 73 L102 75 L100 80 L98 75 L93 73 L98 71 Z" fill="#d8b56a" opacity="0.85" />
    </>
  );
}

function Plane() {
  return (
    <>
      <path d="M8 100 C30 92 34 76 52 72" stroke={INK} strokeWidth="2.2" strokeDasharray="6 7" fill="none" opacity="0.5" strokeLinecap="round" />
      <path d="M58 64 L164 8 L96 96 L84 72 Z" fill={CHALK} stroke="#cfc4b4" strokeWidth="2" strokeLinejoin="round" />
      <path d="M84 72 L164 8 L74 82 Z" fill="#e6ddcf" stroke="#cfc4b4" strokeWidth="2" strokeLinejoin="round" />
    </>
  );
}

export const StickerArt = memo(function StickerArt({ sticker, color }: { sticker: StickerKey; color?: string }) {
  const id = useId().replace(/:/g, "");
  const art = STICKER_ART[sticker];
  const tint = color ?? art.color ?? "#7a3b47";
  return (
    <svg
      viewBox={`0 0 ${art.width} ${art.height}`}
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      aria-hidden
      className="block overflow-visible"
    >
      {sticker === "tape" && <Tape color={tint} id={id} />}
      {sticker === "pin" && <Pin color={tint} />}
      {sticker === "stamp" && <Stamp color={tint} id={id} />}
      {sticker === "key" && <Key color={tint} />}
      {sticker === "flower" && <Flower />}
      {sticker === "heart" && <PaperHeart color={tint} />}
      {sticker === "ticket" && <Ticket id={id} />}
      {sticker === "envelope" && <Envelope />}
      {sticker === "moon" && <Moon />}
      {sticker === "plane" && <Plane />}
    </svg>
  );
});
