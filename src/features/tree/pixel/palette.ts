/**
 * Our Little World in pixel art: the palette (docs/PIXEL_ART_STYLE_GUIDE.md §5, Appendix A).
 *
 * One shared palette of short, hue-shifted ramps: shadows lean cool and
 * violet, lights lean warm and creamy, nothing is pure black or fully
 * saturated. Every entry is indexed; scenes are painted in indices, never
 * in colours, so day, evening and night are palette swaps of the same
 * picture (and the lights a further swap), never a blend laid on top.
 *
 * Most entries derive their evening and night colours from one lighting
 * transform (`relight`); a few are set by hand per phase (skies, glass,
 * things that glow).
 */

export type Phase = "day" | "evening" | "night";
export const PHASES: readonly Phase[] = ["day", "evening", "night"];

/** Light that pixels near a lamp, a fire or a glowing thing receive. */
export type LightKind = "warm" | "fey";

type Rgb = [number, number, number];

type Entry = {
  hex: string;
  /** Hand-set colours for some phases (otherwise relit from `hex`). */
  phases?: Partial<Record<Phase, string>>;
  /** Gives off its own light: unchanged by the night, and unlit by day. */
  emit?: boolean;
};

/** Ramps, darkest first. Names are `<ramp><n>` (grass0 … grass5). */
const RAMPS: Record<string, (string | Entry)[]> = {
  // Outline and deepest shadow: a dark plum, never black.
  ink: ["#221c2a", "#342a3a", "#4a3d4c"],
  grass: ["#2f4a3d", "#3c5d47", "#4f7350", "#688d5d", "#87a76f", "#adc28c"],
  leaf: ["#233a36", "#2f4d3e", "#3f6148", "#557b54", "#739762", "#98b47c"],
  // The Heartwood's foliage: cooler, silvered, its own family.
  fey: ["#1c3238", "#26454a", "#355c5c", "#4c7a72", "#71a08f", "#a6c9b3"],
  soil: ["#35262a", "#4b3532", "#64483d", "#80634e"],
  stone: ["#5b5560", "#776f76", "#958b8a", "#b4a99f", "#d2c7b6", "#e8dfcd"],
  wood: ["#352527", "#4f352f", "#6d4b3a", "#8e6a4d", "#b08c64", "#cdb08a"],
  bark: ["#261f2b", "#382c35", "#4f3f3f", "#6a584d", "#8b7763", "#ad9a80"],
  cream: ["#e4d8c0", "#f2e9d6", "#fbf6ea"],
  water: ["#2a3d5e", "#38537a", "#4e7096", "#6f93af", "#9dbcc9", "#cfe3e0"],
  blue: ["#27345f", "#38508a", "#5876b4", "#8aa6d6", "#c2d3ee"],
  white: ["#9e98af", "#c6c1d3", "#e6e2ec", "#fcfbf6"],
  rose: ["#5e2737", "#873d4a", "#b2626a", "#d69790", "#efc7b8"],
  lilac: ["#43395f", "#615489", "#8a7eb1", "#b8acd4", "#ddd5ea"],
  butter: ["#8b6d35", "#c3a256", "#e6cd88", "#f6e8bb"],
  gold: ["#5f4524", "#8a6a34", "#b8924a", "#ddba6c", "#f3dda0"],
  wine: ["#3a1420", "#561d2b", "#6d2333", "#8b3947", "#ab5d66"],
  sage: ["#46554a", "#5e6f5f", "#7d8e79", "#a2b09a", "#c6cfb9"],
  plaster: ["#9c8775", "#b49f88", "#c9b69d", "#dbcab1", "#e9dcc6"],
  brick: ["#4c2e30", "#6a3f3a", "#8a5546", "#a8705a"],
  slate: ["#2d3044", "#3d4259", "#535a72", "#6f7790"],
  // Things that glow: fixed colours in every phase.
  flame: [
    { hex: "#9a3e2e", emit: true },
    { hex: "#d0703a", emit: true },
    { hex: "#efa950", emit: true },
    { hex: "#fbd77e", emit: true },
    { hex: "#fff4c8", emit: true },
  ],
  // Lamp glass and lit windows: pale and unlit by day, warm at evening and night.
  lamp: [
    { hex: "#b9a991", phases: { evening: "#e9b765", night: "#efbd63" }, emit: true },
    { hex: "#d8cbb2", phases: { evening: "#f6d78e", night: "#fbd987" }, emit: true },
    { hex: "#ece2cc", phases: { evening: "#fff0c2", night: "#fff1bf" }, emit: true },
  ],
  // Window panes seen from outside: the sky reflected by day, lamplight at dusk.
  pane: [
    { hex: "#5f7c92", phases: { evening: "#d99a55", night: "#e9ad57" }, emit: true },
    { hex: "#8eabbd", phases: { evening: "#f0c477", night: "#f8d27e" }, emit: true },
    { hex: "#c3d6dc", phases: { evening: "#fbe2a6", night: "#fde6a8" }, emit: true },
  ],
  // The Grove's own light: moss-lanterns, veins, glow-caps, wisps.
  wisp: [
    { hex: "#7fb9a6", phases: { evening: "#8ccfb6", night: "#7fe0c0" }, emit: true },
    { hex: "#b5ddc8", phases: { evening: "#c3ecd5", night: "#b7f5dc" }, emit: true },
    { hex: "#e6f6ea", phases: { evening: "#effbf0", night: "#f2fff6" }, emit: true },
  ],
  // The Heartwood's veins: bark by day, a slow living light after dark.
  vein: [
    { hex: "#6b584d", phases: { evening: "#6aa894", night: "#62d0ad" }, emit: true },
    { hex: "#8c7763", phases: { evening: "#9fd8c0", night: "#a6f2d4" }, emit: true },
  ],
  firefly: [
    { hex: "#d9e59a", emit: true },
    { hex: "#f6fbd2", emit: true },
  ],
  // Skies, set by hand per phase: banded and dithered, never a smooth gradient.
  sky: [
    { hex: "#93b6cd", phases: { evening: "#5d5f93", night: "#141b33" } },
    { hex: "#a5c3d5", phases: { evening: "#7f74a2", night: "#18213d" } },
    { hex: "#b8d0dc", phases: { evening: "#a985a8", night: "#1d2747" } },
    { hex: "#cbdcdf", phases: { evening: "#d197a1", night: "#232f52" } },
    { hex: "#dce6e0", phases: { evening: "#eaab98", night: "#2a385c" } },
    { hex: "#e9eee2", phases: { evening: "#f4c69b", night: "#334366" } },
  ],
  // Distant hills: atmosphere, hand-set so they fall back in every phase.
  far: [
    { hex: "#9fb5a6", phases: { evening: "#9a8aa5", night: "#26324c" } },
    { hex: "#8aa594", phases: { evening: "#857995", night: "#222c44" } },
    { hex: "#76937f", phases: { evening: "#706683", night: "#1d263c" } },
  ],
  // Window glass seen from inside: the outdoors by day, the dark at night.
  glass: [
    { hex: "#a9c9d6", phases: { evening: "#e3a98f", night: "#1f2a4a" } },
    { hex: "#cfe2e4", phases: { evening: "#f2c799", night: "#2b3962" } },
    { hex: "#eef5ef", phases: { evening: "#f9dfb4", night: "#55628a" } },
  ],
  moon: [
    { hex: "#d0e2e4", phases: { evening: "#f3e7d0", night: "#f4f1e0" }, emit: true },
    { hex: "#e9f0ea", phases: { evening: "#fbf4e2", night: "#fffdf2" }, emit: true },
  ],
  // The light an old tree keeps under its leaves: sunlit green by day, a low gold after dark.
  amber: [
    { hex: "#4d6f5c", phases: { evening: "#8f6a45", night: "#5f5140" }, emit: true },
    { hex: "#557a62", phases: { evening: "#b98549", night: "#94703f" }, emit: true },
    { hex: "#628769", phases: { evening: "#dba75c", night: "#cf9c4e" }, emit: true },
    { hex: "#709579", phases: { evening: "#f6d58d", night: "#f7d88c" }, emit: true },
  ],
  // The bright air behind it, low over the ground, that deepens with its years.
  mist: [
    { hex: "#c4d7c9", phases: { evening: "#eeb596", night: "#2b4462" } },
    { hex: "#d1e0cc", phases: { evening: "#f6cda1", night: "#336074" } },
    { hex: "#dee9d3", phases: { evening: "#fde4b6", night: "#3f7283" } },
  ],
  // Caramel skin: warmer and rosier than any wood or gold.
  skin: ["#98593f", "#c98d66", "#e3b48e"],
};

export type ColorName = string;

export const NAMES: ColorName[] = [];
const ENTRIES: Entry[] = [];
for (const [ramp, list] of Object.entries(RAMPS)) {
  list.forEach((e, i) => {
    NAMES.push(`${ramp}${i}`);
    ENTRIES.push(typeof e === "string" ? { hex: e } : e);
  });
}

/** Index 0 is transparent; colour n is NAMES[n - 1]. */
const INDEX = new Map(NAMES.map((n, i) => [n, i + 1]));

export function idx(name: ColorName): number {
  const i = INDEX.get(name);
  if (i == null) throw new Error(`Unknown palette colour: ${name}`);
  return i;
}

export const PALETTE_SIZE = NAMES.length + 1;

/**
 * Every colour's day value, in palette order: what an editor draws with.
 * Day values are unique, so an authored PNG maps back to exactly one index
 * (scripts/tree-art/import-sprites.mts); scripts/tree-art/export-palette.mts refuses a duplicate.
 */
export const DAY_HEX: readonly string[] = ENTRIES.map((e) => e.hex.toLowerCase());

/** Per entry: emissive (keeps its colour in the dark) and hand-set phases (not derived). */
export const EMISSIVE: readonly boolean[] = ENTRIES.map((e) => !!e.emit);
export const HAND_SET: readonly boolean[] = ENTRIES.map((e) => !!e.phases);

/* ----------------------------------------------------- the lighting swap */

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: Rgb, b: Rgb): Rgb => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const lum = (c: Rgb) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const clamp = (c: Rgb): Rgb => c.map((v) => Math.min(1, Math.max(0, v))) as Rgb;

/** The ambient light of each phase, applied to every colour that isn't hand-set. */
function relight(c: Rgb, phase: Phase): Rgb {
  if (phase === "day") return c;
  if (phase === "evening") {
    // Low gold sun: warm the lights, sink the shadows towards violet.
    const warm = mul(c, [1.0, 0.86, 0.74]);
    const shade = mix(warm, [0.29, 0.22, 0.36], Math.max(0, 0.4 - lum(c)) * 0.7);
    return clamp(mix(shade, [0, 0, 0], 0.08));
  }
  // Night: moonlight, desaturated, blue, still readable.
  const grey: Rgb = [lum(c), lum(c), lum(c)];
  const flat = mix(c, grey, 0.5);
  return clamp([flat[0] * 0.4 + 0.035, flat[1] * 0.46 + 0.045, flat[2] * 0.66 + 0.085]);
}

/** What a colour looks like in a lamp's (or the Grove's) light. */
function lit(c: Rgb, kind: LightKind): Rgb {
  if (kind === "warm") return clamp(mix(c, mul(c, [1.12, 0.94, 0.7]), 0.6));
  return clamp(mix(c, mul(c, [0.78, 1.08, 1.06]), 0.55));
}

/**
 * One table per phase and light level: rgba bytes for each palette index.
 * level 0 is ambient; 1 and 2 are nearer a light (warm or fey).
 */
export type Tables = Record<Phase, Record<LightKind, [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray]>>;

function table(fn: (e: Entry) => Rgb): Uint8ClampedArray {
  const out = new Uint8ClampedArray(PALETTE_SIZE * 4);
  ENTRIES.forEach((e, i) => {
    const c = fn(e);
    out.set([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), 255], (i + 1) * 4);
  });
  return out;
}

function base(e: Entry, phase: Phase): Rgb {
  const set = e.phases?.[phase];
  if (set) return hex(set);
  if (e.emit) return hex(e.hex);
  return relight(hex(e.hex), phase);
}

let cached: Tables | null = null;

export function tables(): Tables {
  if (cached) return cached;
  const out = {} as Tables;
  for (const phase of PHASES) {
    out[phase] = {} as Tables[Phase];
    for (const kind of ["warm", "fey"] as const) {
      const ambient = table((e) => base(e, phase));
      // By day lights change nothing; at evening a little; at night most.
      const reach = phase === "day" ? 0 : phase === "evening" ? 0.55 : 1;
      const full = (e: Entry) => {
        if (e.emit || e.phases) return base(e, phase);
        const day = hex(e.hex);
        return mix(base(e, phase), lit(mix(day, base(e, phase), 0.25), kind), reach);
      };
      const half = table((e) => mix(base(e, phase), full(e), 0.58));
      out[phase][kind] = [ambient, half, table(full)];
    }
  }
  cached = out;
  return out;
}

/** The colour of a palette entry, as CSS, for swatches on the review page. */
export function cssOf(name: ColorName, phase: Phase = "day"): string {
  const t = tables()[phase].warm[0];
  const o = idx(name) * 4;
  return `rgb(${t[o]} ${t[o + 1]} ${t[o + 2]})`;
}

export const RAMP_NAMES = Object.keys(RAMPS);
export const rampLength = (ramp: string) => RAMPS[ramp]?.length ?? 0;
