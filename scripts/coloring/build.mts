/**
 * Draws the built-in illustrations (scenes.mts) into colouring pages:
 *
 *   src/features/coloring/illustrations/data/<id>.json   regions and palette
 *   src/features/coloring/illustrations/stats.json       counts, for the gallery
 *   public/coloring/<id>.svg                             the finished picture, for thumbnails
 *
 *   npm run coloring:build [id …]
 *
 * Each shape is painted in a colour of its own, without anti-aliasing, so
 * the picture is a map of areas; geometry.ts then traces it.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import sharp from "sharp";
import { buildPage, components, inscribed, smoothLabels, PAGE_SIZE, type Page } from "../../src/features/coloring/geometry.ts";
import { SCENES } from "./scenes.mts";
import type { Scene } from "./shapes.mts";

const DATA = "src/features/coloring/illustrations/data";
const THUMBS = "public/coloring";
const STATS = "src/features/coloring/illustrations/stats.json";
/** The least room an area may leave for its number, in page units. */
const ROOM = 8;

async function paint(scene: Scene): Promise<{ page: Page; joined: number }> {
  const { w, h } = scene;
  const id = (i: number) => `rgb(${(i + 1) >> 8},${(i + 1) & 255},0)`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" shape-rendering="crispEdges">${scene.shapes.map((shape, i) => `<path d="${shape.d}" fill="${id(i)}"/>`).join("")}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let map: Int32Array = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) map[i] = data[i * info.channels] * 256 + data[i * info.channels + 1] - 1;
  map = smoothLabels(map, w, h, 2, 1);

  let areas = components(map, w, h);
  let joined = 0;
  const room = (ROOM * Math.max(w, h)) / PAGE_SIZE;
  for (let round = 0; round < 40; round++) {
    const { radius } = inscribed(areas.labels, areas.count, w, h);
    const tight = [...radius.keys()].filter((i) => radius[i] < room).sort((a, b) => radius[a] - radius[b]);
    if (!tight.length) break;
    // A sliver joins the neighbour it shares the longest border with.
    const small = new Set(tight);
    const borders = new Map<number, Map<number, number>>();
    for (let i = 0; i < w * h; i++) {
      const a = areas.labels[i];
      if (!small.has(a)) continue;
      for (const j of [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || areas.labels[j] === a) continue;
        const own = borders.get(a) ?? new Map<number, number>();
        own.set(areas.labels[j], (own.get(areas.labels[j]) ?? 0) + 1);
        borders.set(a, own);
      }
    }
    const into = new Map<number, number>();
    const settled = new Set<number>();
    for (const a of tight) {
      if (settled.has(a)) continue;
      const best = [...borders.get(a)!].sort((x, y) => y[1] - x[1])[0][0];
      if (into.has(best)) continue;
      into.set(a, best);
      settled.add(best);
      joined++;
    }
    const shapeOf = new Int32Array(areas.count);
    for (let i = 0; i < w * h; i++) shapeOf[areas.labels[i]] = map[i];
    map = areas.labels.map((a) => shapeOf[into.get(a) ?? a]);
    areas = components(map, w, h);
  }

  const shapeOf = new Int32Array(areas.count);
  for (let i = 0; i < w * h; i++) shapeOf[areas.labels[i]] = map[i];
  const lightness = (hex: string) => [1, 3, 5].reduce((sum, at, k) => sum + parseInt(hex.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][k], 0);
  const used = [...new Set([...shapeOf].map((i) => scene.shapes[i].color))].sort((a, b) => lightness(scene.palette[b]) - lightness(scene.palette[a]));
  for (const name of used) if (!scene.palette[name]) throw new Error(`no colour named ${name}`);
  return {
    page: buildPage(areas.labels, [...shapeOf].map((i) => used.indexOf(scene.shapes[i].color)), areas.count, used.map((name) => scene.palette[name]), w, h),
    joined,
  };
}

const picture = (page: Page) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${page.w} ${page.h}">${page.palette
    .map((color, c) => `<path fill="${color}" stroke="${color}" fill-rule="evenodd" d="${page.regions.filter((r) => r.c === c).map((r) => r.d).join("")}"/>`)
    .join("")}</svg>`;

mkdirSync(DATA, { recursive: true });
mkdirSync(THUMBS, { recursive: true });
const wanted = process.argv.slice(2);
const stats: Record<string, { w: number; h: number; regions: number; colors: number }> = existsSync(STATS) ? JSON.parse(readFileSync(STATS, "utf8")) : {};
await Promise.all(
  Object.entries(SCENES)
    .filter(([id]) => !wanted.length || wanted.includes(id))
    .map(async ([id, scene]) => {
      const { page, joined } = await paint(scene);
      writeFileSync(`${DATA}/${id}.json`, JSON.stringify(page));
      writeFileSync(`${THUMBS}/${id}.svg`, picture(page));
      stats[id] = { w: page.w, h: page.h, regions: page.regions.length, colors: page.palette.length };
      console.log(`${id}: ${page.regions.length} areas, ${page.palette.length} colours, ${joined} slivers joined, ${Math.round(JSON.stringify(page).length / 1024)} KB`);
    }),
);
writeFileSync(STATS, `${JSON.stringify(Object.fromEntries(Object.keys(SCENES).map((id) => [id, stats[id]])), null, 2)}\n`);
