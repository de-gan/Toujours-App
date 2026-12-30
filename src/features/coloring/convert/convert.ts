/**
 * Photo → colouring page. A recognizable, simplified drawing with areas big
 * enough to tap, never a copy of the photo.
 *
 *   1. smooth texture away, keep edges          filters.ts
 *   2. cut into small patches (SLIC)            segments.ts
 *   3. join neighbours that belong together     segments.ts
 *   4. choose the palette from the regions      segments.ts
 *   5. join what is too small, until it passes  below
 *   6. trace clean outlines, place the numbers  geometry.ts
 *
 * Pure: runs in a Web Worker, so a photo is converted on the person's own
 * device. The rest of the app depends only on `convertPhoto` and `Page`, so
 * the method can be changed without touching the colouring screen.
 */
import { buildPage, components, inscribed, smoothLabels, PAGE_SIZE, type Page } from "../geometry.ts";
import { labToHex } from "./color.ts";
import { edges, importance, smoothTexture, toLabPixels } from "./filters.ts";
import { choosePalette, RegionGraph, superpixels, type Patch } from "./segments.ts";

export const PRESET_IDS = ["simple", "standard", "detailed"] as const;
export type PresetId = (typeof PRESET_IDS)[number];

type Preset = {
  /** Offered colours: the starting number and the range around it. */
  colors: number;
  minColors: number;
  maxColors: number;
  /** Regions aimed for, and the most a page may have. */
  regions: number;
  maxRegions: number;
  /** Smallest region, as a share of the page's area and of its shorter side. */
  minArea: number;
  minRadius: number;
};

export const PRESETS: Record<PresetId, Preset> = {
  simple: { colors: 10, minColors: 6, maxColors: 12, regions: 90, maxRegions: 120, minArea: 0.0013, minRadius: 0.0125 },
  standard: { colors: 15, minColors: 8, maxColors: 18, regions: 160, maxRegions: 200, minArea: 0.0006, minRadius: 0.0088 },
  detailed: { colors: 22, minColors: 12, maxColors: 26, regions: 250, maxRegions: 300, minArea: 0.00034, minRadius: 0.0068 },
};

/** The photo is read at this size: more would only add texture to remove. */
export const WORKING_SIZE = 480;

/** No region may leave less room than this for its number (page units). */
export const MIN_RADIUS = 5.5;

export type ConvertInput = {
  data: ArrayLike<number>;
  width: number;
  height: number;
  channels: 3 | 4;
  preset: PresetId;
  colors: number;
  /** 0, 1, 2…: each is another reading of the same photo. */
  variation: number;
};

export type Quality = { regions: number; colors: number; medianArea: number; smallestRadius: number };

export function convertPhoto(input: ConvertInput): { page: Page; quality: Quality } {
  const { width: w, height: h } = input;
  const preset = PRESETS[input.preset];
  const area = w * h;
  const fine = input.preset !== "simple";

  const original = toLabPixels(input.data, w, h, input.channels);
  const matters = importance(original, w, h);
  let pixels = original;
  for (const [radius, range] of fine ? [[2, 8], [3, 7], [3, 6]] : [[3, 9], [4, 7], [4, 6]]) {
    pixels = smoothTexture(pixels, w, h, radius, range);
  }
  const edge = edges(pixels, w, h);

  const shift = (0.5 + input.variation * 0.618) % 1;
  const patches = superpixels(pixels, edge, w, h, 2600 + (input.variation % 3) * 220, 6, shift);
  const graph = new RegionGraph(patches.labels, patches.count, pixels, edge, matters, w, h);
  graph.reduce(Math.round(preset.regions * 3.2));

  const palette = choosePalette(graph.patches.filter((patch): patch is Patch => patch !== null), input.colors);
  const paint = graph.patches.map((patch) => (patch ? palette.nearest(patch) : -1));
  let colors: Int32Array = patches.labels.map((label) => paint[graph.find(label)]);
  colors = smoothLabels(colors, w, h, Math.max(2, Math.round(Math.sqrt(area) * (fine ? 0.0045 : 0.0055))), fine ? 2 : 3);

  // Join small regions until every one is worth colouring. A page still over
  // its limit is simplified further rather than let through.
  const floor = (MIN_RADIUS * Math.max(w, h)) / PAGE_SIZE;
  let regions = components(colors, w, h);
  for (let strictness = 1; ; strictness *= 1.4) {
    for (let round = 0; round < 12; round++) {
      const joined = joinSmall(regions, colors, {
        minArea: preset.minArea * area * strictness,
        minRadius: preset.minRadius * Math.min(w, h) * Math.sqrt(strictness),
        floor,
        surplus: regions.count - preset.regions,
      });
      if (!joined) break;
      colors = smoothLabels(joined, w, h, 2, 1);
      regions = components(colors, w, h);
    }
    if (regions.count <= preset.maxRegions || strictness > 30) break;
  }
  // Smoothing can pinch off a sliver: join those without smoothing again.
  for (let round = 0; round < 20; round++) {
    const joined = joinSmall(regions, colors, { minArea: 0, minRadius: 0, floor, surplus: 0 });
    if (!joined) break;
    colors = joined;
    regions = components(colors, w, h);
  }

  function joinSmall(
    from: { labels: Int32Array; count: number },
    painted: Int32Array,
    limits: { minArea: number; minRadius: number; floor: number; surplus: number },
  ): Int32Array | null {
    const now = new RegionGraph(from.labels, from.count, pixels, edge, matters, w, h);
    const { radius } = inscribed(from.labels, from.count, w, h);
    const colorOf = new Int32Array(from.count);
    for (let i = 0; i < area; i++) colorOf[from.labels[i]] = painted[i];

    const order = Array.from({ length: from.count }, (_, i) => i).sort((a, b) => now.patches[a]!.size - now.patches[b]!.size);
    const grown = new Set<number>();
    let surplus = limits.surplus;
    let changed = false;
    for (const i of order) {
      const patch = now.patches[i];
      if (!patch || grown.has(i)) continue;
      const home = now.home(i);
      if (!home) continue;
      // What matters may be smaller, and half the size again if it stands out: an eye, a mouth.
      const standsOut = home.contrast > 16 && patch.importance > 0.25;
      const scale = (1.45 - 0.7 * Math.min(1, patch.importance)) * (standsOut ? 0.5 : 1);
      const impossible = radius[i] < limits.floor;
      const tooSmall = impossible || patch.size < limits.minArea * scale || radius[i] < limits.minRadius * scale;
      const spare = surplus > 0 && patch.size <= limits.minArea * 4;
      if (!tooSmall && !spare) continue;
      if (!impossible && now.patches[home.index]!.size < patch.size) continue;
      now.join(home.index, i);
      grown.add(home.index);
      surplus--;
      changed = true;
    }
    return changed ? from.labels.map((label) => colorOf[now.find(label)]) : null;
  }

  // Number the colours that are left from light to dark.
  const colorOf = new Int32Array(regions.count);
  const sizes = new Int32Array(regions.count);
  for (let i = 0; i < area; i++) {
    colorOf[regions.labels[i]] = colors[i];
    sizes[regions.labels[i]]++;
  }
  const used = [...new Set(colorOf)].sort((a, b) => palette.colors[b][0] - palette.colors[a][0]);
  const place = new Map(used.map((color, i) => [color, i]));
  // A touch lighter and brighter than the photo: paint, not shadow.
  const hex = used.map((color) => {
    const [L, a, b] = palette.colors[color];
    return labToHex([Math.min(97, 4 + L * 0.98), a * 1.14, b * 1.14]);
  });

  const page = buildPage(regions.labels, Array.from(colorOf, (color) => place.get(color)!), regions.count, hex, w, h);
  sizes.sort();
  return {
    page,
    quality: {
      regions: regions.count,
      colors: used.length,
      medianArea: sizes[regions.count >> 1] / area,
      smallestRadius: Math.min(...page.regions.map((region) => region.r)),
    },
  };
}
