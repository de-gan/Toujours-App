/**
 * The ornaments: fine-line drawings in the manner of a hand-engraved plate
 * (crescent moons and dotted stars, a sun of dotted rays, a sprig, a wave,
 * a lotus). Decorative only, never information, and never animated on
 * their own: at most they turn a little under the pointer.
 *
 * Each is the inner markup of a 120 × 120 SVG drawn in `currentColor`, so
 * the same drawing serves inline (<Ornament>) and as a CSS mask
 * (ornamentMask) behind a card's content. Authored here, never from data.
 */

const n = (value: number) => Math.round(value * 100) / 100;

/** A small four-pointed star, drawn with curved sides. */
const sparkle = (x: number, y: number, size: number) =>
  `<path d="M${n(x)} ${n(y - size)}Q${n(x)} ${n(y)} ${n(x + size)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + size)}Q${n(x)} ${n(y)} ${n(x - size)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - size)}Z" fill="currentColor" stroke="none"/>`;

const dot = (x: number, y: number, r = 0.9) => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="currentColor" stroke="none"/>`;

/** Dots along a vertical line, getting smaller away from the start. */
const dottedLine = (x: number, y: number, step: number, count: number, up = false) =>
  Array.from({ length: count }, (_, i) => dot(x, y + (up ? -1 : 1) * step * (i + 1), Math.max(0.45, 1 - i * 0.16))).join("");

/** A leaf from (x, y), pointing at angle (degrees), of a given length. */
const leaf = (x: number, y: number, angle: number, length: number) => {
  const a = (angle * Math.PI) / 180;
  const tx = x + Math.cos(a) * length;
  const ty = y + Math.sin(a) * length;
  const w = length * 0.42;
  const mx = (x + tx) / 2;
  const my = (y + ty) / 2;
  const px = -Math.sin(a) * w;
  const py = Math.cos(a) * w;
  return `<path d="M${n(x)} ${n(y)}Q${n(mx + px)} ${n(my + py)} ${n(tx)} ${n(ty)}Q${n(mx - px)} ${n(my - py)} ${n(x)} ${n(y)}Z"/><path d="M${n(x)} ${n(y)}L${n(mx + (tx - mx) * 0.7)} ${n(my + (ty - my) * 0.7)}" stroke-width="0.6"/>`;
};

const moon = [
  // The crescent: the outer arc, then the inner one back.
  `<path d="M72 30A34 34 0 1 0 72 90A30.5 30.5 0 1 1 72 30Z"/>`,
  sparkle(82, 40, 5),
  sparkle(92, 62, 3),
  sparkle(78, 80, 2.2),
  dottedLine(72, 92, 5, 4),
  dottedLine(72, 28, 5, 3, true),
  dot(100, 44, 0.8),
].join("");

const sun = (() => {
  const parts = [`<circle cx="60" cy="60" r="15"/>`, `<circle cx="60" cy="60" r="20" stroke-dasharray="0.1 3.2"/>`];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const long = i % 2 === 0;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    if (long) {
      parts.push(`<path d="M${n(60 + cos * 25)} ${n(60 + sin * 25)}L${n(60 + cos * 38)} ${n(60 + sin * 38)}"/>`);
      parts.push(dot(60 + cos * 43, 60 + sin * 43, 0.85), dot(60 + cos * 48, 60 + sin * 48, 0.6));
    } else {
      parts.push(dot(60 + cos * 27, 60 + sin * 27, 0.8), dot(60 + cos * 32, 60 + sin * 32, 0.65), dot(60 + cos * 37, 60 + sin * 37, 0.5));
    }
  }
  return parts.join("");
})();

const wave = [
  `<path d="M14 72C26 72 30 52 46 52C60 52 60 70 72 70C80 70 82 62 78 58C74 54 66 58 70 64"/>`,
  `<path d="M14 82C30 82 36 64 50 64C62 64 66 80 80 80C92 80 98 68 106 68"/>`,
  `<path d="M14 92C34 92 40 78 54 78C66 78 72 90 86 90C96 90 100 84 106 84"/>`,
  sparkle(88, 40, 3.5),
  dot(98, 50, 0.8),
  dot(78, 34, 0.7),
].join("");

const sprig = (() => {
  // The stem, a soft curve from the lower left; leaves alternate along it.
  const parts = [`<path d="M24 104C40 84 58 60 98 22"/>`];
  const at = (t: number) => {
    // A cubic through (24,104) (40,84) (58,60) (98,22)
    const u = 1 - t;
    const x = u * u * u * 24 + 3 * u * u * t * 40 + 3 * u * t * t * 58 + t * t * t * 98;
    const y = u * u * u * 104 + 3 * u * u * t * 84 + 3 * u * t * t * 60 + t * t * t * 22;
    return [x, y] as const;
  };
  const leaves: [number, number, number][] = [
    [0.18, -95, 15],
    [0.3, 10, 16],
    [0.44, -110, 15],
    [0.56, -5, 14],
    [0.68, -125, 12],
    [0.79, -20, 11],
    [0.9, -135, 9],
  ];
  for (const [t, angle, length] of leaves) {
    const [x, y] = at(t);
    parts.push(leaf(x, y, angle, length));
  }
  parts.push(leaf(98, 22, -45, 9));
  parts.push(dot(30, 72, 0.8), dot(36, 64, 0.6), dot(86, 92, 0.8), sparkle(80, 82, 2.6));
  return parts.join("");
})();

const infinity = [
  `<path d="M60 60C68 46 80 40 90 44C100 48 100 72 90 76C80 80 68 74 60 60C52 46 40 40 30 44C20 48 20 72 30 76C40 80 52 74 60 60Z"/>`,
  sparkle(60, 26, 4),
  dottedLine(60, 30, 4.5, 2),
  sparkle(60, 94, 3),
  dottedLine(60, 90, 4.5, 2, true),
  dot(14, 60, 0.8),
  dot(106, 60, 0.8),
].join("");

const mountain = [
  `<path d="M12 96L44 54L58 72L74 46L108 96"/>`,
  `<path d="M38 62L44 54L50 62" stroke-width="0.6"/>`,
  `<path d="M68 55L74 46L80 55" stroke-width="0.6"/>`,
  `<path d="M12 96H108"/>`,
  `<path d="M66 18A12 12 0 1 0 66 40A9.5 9.5 0 0 1 66 18Z"/>`,
  sparkle(86, 26, 3),
  dot(94, 38, 0.7),
  dot(40, 30, 0.7),
  dot(30, 40, 0.55),
].join("");

const lotus = [
  // Centre petal, the pair beside it, the outer pair lying open.
  `<path d="M60 34C70 48 70 70 60 84C50 70 50 48 60 34Z"/>`,
  `<path d="M60 84C58 66 64 50 80 42C84 58 76 76 60 84Z"/>`,
  `<path d="M60 84C62 66 56 50 40 42C36 58 44 76 60 84Z"/>`,
  `<path d="M60 84C70 70 86 64 102 66C96 80 80 86 60 84Z"/>`,
  `<path d="M60 84C50 70 34 64 18 66C24 80 40 86 60 84Z"/>`,
  `<path d="M34 92H86"/>`,
  dot(26, 92, 0.8),
  dot(94, 92, 0.8),
  sparkle(60, 20, 3.2),
  dottedLine(60, 23, 3.6, 2),
].join("");

const planet = [
  `<circle cx="60" cy="60" r="20"/>`,
  `<path d="M42 66C18 76 14 86 24 88C36 90 64 80 86 66C104 54 108 42 96 40C90 39 84 41 78 44"/>`,
  sparkle(94, 22, 4),
  sparkle(24, 32, 2.6),
  dot(34, 22, 0.8),
  dot(104, 78, 0.8),
  dot(92, 96, 0.6),
].join("");

/** A row of the moon's phases, from new to full and back. */
const phases = (() => {
  const parts: string[] = [];
  const xs = [16, 38, 60, 82, 104];
  xs.forEach((x, i) => {
    const r = i === 2 ? 9 : 7;
    parts.push(`<circle cx="${x}" cy="60" r="${r}"/>`);
    if (i === 2) parts.push(`<circle cx="${x}" cy="60" r="${r - 3}" fill="currentColor" stroke="none" opacity="0.35"/>`);
    if (i === 1) parts.push(`<path d="M${x} ${60 - r}A${r} ${r} 0 0 1 ${x} ${60 + r}A${r * 0.45} ${r} 0 0 0 ${x} ${60 - r}Z" fill="currentColor" stroke="none" opacity="0.45"/>`);
    if (i === 3) parts.push(`<path d="M${x} ${60 - r}A${r} ${r} 0 0 0 ${x} ${60 + r}A${r * 0.45} ${r} 0 0 1 ${x} ${60 - r}Z" fill="currentColor" stroke="none" opacity="0.45"/>`);
  });
  parts.push(sparkle(60, 34, 3.2), dottedLine(60, 37, 3.6, 2), sparkle(60, 86, 2.4), dottedLine(60, 83, 3.6, 2, true));
  return parts.join("");
})();

export const ORNAMENTS = { moon, sun, wave, sprig, infinity, mountain, lotus, planet, phases } as const;
export type OrnamentName = keyof typeof ORNAMENTS;

const svg = (inner: string, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none" stroke="${color}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${inner.replaceAll("currentColor", color)}</svg>`;

/** The drawing as a CSS url(), black on transparent, for mask-image. */
export function ornamentMask(name: OrnamentName): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg(ORNAMENTS[name], "#000"))}")`;
}
