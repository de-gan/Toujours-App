/**
 * Turns the hand-finished OpenPixel art into indexed sprites
 * (docs/PIXEL_ART_STYLE_GUIDE.md §10).
 *
 *   npm run art:import      # write src/features/world/pixel/sprites/*.gen.ts
 *   npm run art:check       # verify only (also run by the unit tests)
 *
 * For every entry of art/world/manifest.json it reads
 *   art/world/<category>/<id>.openpixel  the source: frames, their durations, the canvas size
 *   art/world/<category>/<id>.png        the export (OpenPixel export_sheet, views ["front"], scale 1)
 * and refuses, naming the file, when:
 *   - the category or scale is unknown (src/features/world/pixel/core.ts);
 *   - the id is not in the catalog it names (constants.ts, or "scenery": the
 *     manifest's own list for pieces no catalog has), or is listed twice;
 *   - the PNG is not frames × canvas, has half-transparent or off-palette pixels;
 *   - the PNG and the source differ (edited but not re-exported);
 *   - a "states" entry's state names don't match its frame count.
 * It warns when a sprite touches its canvas edge (no 1 px margin) or
 * exceeds the size budget of its scale.
 *
 * It writes one module per category with art, sprites/<category>.gen.ts
 * (export SPRITES: every frame as a `Sprite`, rows plus a key of palette
 * names, with its duration, trimmed to the box all frames share, and the
 * foot anchor), and sprites/loaders.gen.ts (a lazy import per category, for
 * registry.ts). With --check it writes nothing and fails if anything
 * generated is out of date. No dependency: Node's zlib only.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { inflateRawSync, inflateSync } from "node:zlib";

// Node runs the .ts directly; computed paths keep the app's tsc (no .ts imports) out of it.
const at = (p: string) => new URL(`../../${p}`, import.meta.url);
const ENGINE = "src/features/world/pixel";
const { DAY_HEX, NAMES } = (await import(at(`${ENGINE}/palette.ts`).href)) as typeof import("../../src/features/world/pixel/palette");
const CORE = (await import(at(`${ENGINE}/core.ts`).href)) as typeof import("../../src/features/world/pixel/core");
const CATALOG = (await import(at("src/features/world/constants.ts").href)) as Record<string, unknown>;
const FAMILIES = ["fabric", "wood", "paint", "metal", "ceramic"];

type Entry = {
  id: string;
  category: string;
  catalog: string;
  scale: "exterior" | "interior" | "ui";
  kind: "still" | "states" | "loop";
  states?: string[];
  swaps?: string[];
  phases?: ("day" | "evening" | "night")[];
  anchor?: [number, number];
  /** A companion drawing of the same id (rose-blue.sway): file <id>.<variant>, key "<id>.<variant>". */
  variant?: string;
};

const KEYS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const BY_HEX = new Map(DAY_HEX.map((h, i) => [h, NAMES[i]]));
const check = process.argv.includes("--check");

const errors: string[] = [];
const warnings: string[] = [];
const fail = (file: string, msg: string) => errors.push(`${file}: ${msg}`);

/* ------------------------------------------------------------- decoding */

type Image = { w: number; h: number; names: (string | null)[] };

function decodePng(file: string, buf: Buffer): Image | null {
  if (buf.readUInt32BE(0) !== 0x89504e47) return fail(file, "not a PNG"), null;
  let o = 8;
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat: Buffer[] = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o);
    const kind = buf.toString("latin1", o + 4, o + 8);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (kind === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    o += 12 + len;
  }
  if (depth !== 8 || (type !== 6 && type !== 2) || interlace) return fail(file, `unsupported PNG (depth ${depth}, type ${type}): export RGBA at scale 1`), null;
  const bpp = type === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const px = new Uint8Array(w * h * bpp);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const pred = [0, a, b, (a + b) >> 1, paeth][f];
      if (pred === undefined) return fail(file, `bad PNG filter ${f}`), null;
      px[y * stride + x] = (v + pred) & 255;
    }
  }
  const names: (string | null)[] = [];
  const bad = new Set<string>();
  for (let i = 0; i < w * h; i += 1) {
    const [r, g, b] = px.subarray(i * bpp, i * bpp + 3);
    const alpha = bpp === 4 ? px[i * 4 + 3] : 255;
    if (alpha === 0) { names.push(null); continue; }
    if (alpha !== 255) { bad.add(`half-transparent (alpha ${alpha})`); names.push(null); continue; }
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    const n = BY_HEX.get(hex);
    if (!n) bad.add(hex);
    names.push(n ?? null);
  }
  if (bad.size) return fail(file, `not in the palette: ${[...bad].join(", ")}`), null;
  return { w, h, names };
}

type Source = { w: number; h: number; durations: number[]; frames: (string | null)[][] };

/** An OpenPixel file: cels are raw-deflated palette indices, x + y·w, y counted from the bottom. */
function decodeSource(file: string, text: string): Source | null {
  const d = JSON.parse(text) as { format: string; size: [number, number, number]; palette: string[]; frames: { duration: number }[]; cels: { frame: number; layer: number; data: string; encoding: string }[]; layers: { visible: boolean }[] };
  if (d.format !== "openpixel") return fail(file, "not an OpenPixel file"), null;
  const [w, h, depth] = d.size;
  if (depth !== 1) return fail(file, "not a 2D sprite (depth must be 1)"), null;
  const frames = d.frames.map(() => Array<string | null>(w * h).fill(null));
  for (const cel of d.cels) {
    if (!d.layers[cel.layer]?.visible) continue;
    if (cel.encoding !== "zlib-base64") return fail(file, `unknown cel encoding ${cel.encoding}`), null;
    const raw = inflateRawSync(Buffer.from(cel.data, "base64"));
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const i = raw[x + y * w];
      if (!i) continue;
      const hex = d.palette[i]?.toLowerCase();
      const n = hex ? BY_HEX.get(hex) : undefined;
      if (!n) { fail(file, `colour ${hex} at (${x}, ${h - 1 - y}) is not in the palette`); continue; }
      frames[cel.frame][(h - 1 - y) * w + x] = n; // later (upper) layers win
    }
  }
  return { w, h, durations: d.frames.map((f) => f.duration), frames };
}

/* --------------------------------------------------------------- import */

const manifest = JSON.parse(readFileSync(at("art/world/manifest.json"), "utf8")) as { scenery: string[]; assets: Entry[] };
const byCategory = new Map<string, string[]>();
const seen = new Set<string>();
const report: string[] = [];

for (const e of manifest.assets) {
  const name = e.variant ? `${e.id}.${e.variant}` : e.id;
  const base = `art/world/${e.category}/${name}`;
  if (!(CORE.CATEGORIES as readonly string[]).includes(e.category)) { fail(base, `unknown category ${e.category} (core.ts CATEGORIES)`); continue; }
  if (!(CORE.SCALES as readonly string[]).includes(e.scale)) { fail(base, `unknown scale ${e.scale}`); continue; }
  for (const f of e.swaps ?? []) if (!FAMILIES.includes(f)) fail(base, `unknown swatch family ${f}`);
  if (seen.has(name)) fail(base, "listed twice in the manifest");
  seen.add(name);
  const list = e.catalog === "scenery" ? manifest.scenery : CATALOG[e.catalog];
  if (!Array.isArray(list)) fail(base, `catalog ${e.catalog} is not in constants.ts`);
  else if (!list.includes(e.id)) fail(base, `${e.id} is not in ${e.catalog}`);
  const srcFile = at(`${base}.openpixel`);
  const pngFile = at(`${base}.png`);
  if (!existsSync(srcFile)) { fail(`${base}.openpixel`, "missing (keep the source next to the export)"); continue; }
  if (!existsSync(pngFile)) { fail(`${base}.png`, "missing: export_sheet views [\"front\"] scale 1"); continue; }
  const src = decodeSource(`${base}.openpixel`, readFileSync(srcFile, "utf8"));
  const png = decodePng(`${base}.png`, readFileSync(pngFile));
  if (!src || !png) continue;
  const n = src.frames.length;
  if (png.w !== src.w * n || png.h !== src.h) { fail(`${base}.png`, `is ${png.w}×${png.h}; the source is ${n} frame(s) of ${src.w}×${src.h}: re-export`); continue; }
  // the export must be the source
  let stale = false;
  for (let f = 0; f < n && !stale; f += 1) for (let y = 0; y < src.h && !stale; y += 1) for (let x = 0; x < src.w; x += 1) {
    if (src.frames[f][y * src.w + x] !== png.names[y * png.w + f * src.w + x]) { stale = true; break; }
  }
  if (stale) { fail(`${base}.png`, "differs from the .openpixel source: re-export it"); continue; }
  if (e.kind === "states" && e.states?.length !== n) fail(base, `${n} frame(s) but states ${JSON.stringify(e.states)}`);
  if (e.kind === "still" && n !== 1) fail(base, `a still has ${n} frames`);
  if (e.kind === "loop" && n < 2) fail(base, "a loop needs at least two frames");

  // the box all frames share; a margin warning
  let x0 = src.w, y0 = src.h, x1 = -1, y1 = -1, edge = false;
  for (const fr of src.frames) for (let y = 0; y < src.h; y += 1) for (let x = 0; x < src.w; x += 1) {
    if (!fr[y * src.w + x]) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    if (x === 0 || y === 0 || x === src.w - 1 || y === src.h - 1) edge = true;
  }
  if (x1 < 0) { fail(base, "is empty"); continue; }
  if (edge) warnings.push(`${base}: touches its canvas edge; keep a 1 px margin so OpenPixel's checks see the outline`);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const budget = CORE.SIZE_BUDGET[e.scale];
  if (w > budget.w || h > budget.h) warnings.push(`${base}: ${w}×${h} is over the ${e.scale} budget ${budget.w}×${budget.h}`);

  const used = [...new Set(src.frames.flat().filter((v): v is string => !!v))].sort((a, b) => NAMES.indexOf(a) - NAMES.indexOf(b));
  if (used.length > KEYS.length) { fail(base, "too many colours"); continue; }
  const key = new Map(used.map((nm, i) => [nm, KEYS[i]]));
  const frames = src.frames.map((fr) => {
    const rows: string[] = [];
    for (let y = y0; y <= y1; y += 1) {
      let row = "";
      for (let x = x0; x <= x1; x += 1) row += fr[y * src.w + x] ? key.get(fr[y * src.w + x]!) : ".";
      rows.push(row);
    }
    return rows;
  });
  const anchor = e.anchor ? { x: e.anchor[0] - x0, y: e.anchor[1] - y0 } : { x: Math.floor((w - 1) / 2), y: h - 1 };
  const keyText = `{ ${used.map((nm) => `${key.get(nm)}: "${nm}"`).join(", ")} }`;
  const opt = [
    e.states ? `states: ${JSON.stringify(e.states)}` : "",
    e.swaps ? `swaps: ${JSON.stringify(e.swaps)}` : "",
    e.phases ? `phases: ${JSON.stringify(e.phases)}` : "",
  ].filter(Boolean).map((s) => `    ${s},\n`).join("");
  const block =
    `  /** ${e.category}/${name}: ${w}×${h}, ${n} frame${n > 1 ? "s" : ""}, ${used.length} colours. */\n` +
    `  "${name}": {\n` +
    `    id: "${name}", category: "${e.category}", scale: "${e.scale}", kind: "${e.kind}", w: ${w}, h: ${h},\n` +
    `    anchor: { x: ${anchor.x}, y: ${anchor.y} },\n` +
    `    durations: [${src.durations.join(", ")}],\n` + opt +
    `    frames: [\n` +
    frames.map((rows) => `      { key: K${seen.size}, rows: [\n${rows.map((r) => `        "${r}",`).join("\n")}\n      ] },`).join("\n") +
    `\n    ],\n  },`;
  const blocks = byCategory.get(e.category) ?? [];
  blocks.push(`const K${seen.size}: Sprite["key"] = ${keyText};\n@@${block}`);
  byCategory.set(e.category, blocks);
  report.push(`${e.category}/${name}: ${w}×${h} × ${n} (${src.durations.join("/")} ms), ${used.length} colours`);
}

if (errors.length) {
  console.error(`Refused:\n  ${errors.join("\n  ")}`);
  process.exit(1);
}

const stale: string[] = [];
const outDir = `${ENGINE}/sprites`;
mkdirSync(at(`${outDir}/`), { recursive: true });
const write = (file: string, text: string) => {
  const url = at(`${outDir}/${file}`);
  const old = existsSync(url) ? readFileSync(url, "utf8") : "";
  if (old === text) return;
  if (check) stale.push(`${outDir}/${file}`);
  else writeFileSync(url, text);
};
const HEADER = (what: string) => `/**\n * GENERATED by scripts/world-art/import-sprites.mts from art/world/manifest.json\n * and ${what}. Do not edit: change the drawing in OpenPixel, export it, and run\n * \`npm run art:import\`.\n */\n`;
const categories = [...byCategory.keys()].sort();
for (const category of categories) {
  const blocks = byCategory.get(category)!;
  const consts = blocks.map((b) => b.split("\n@@")[0]).join("\n");
  const body = blocks.map((b) => b.split("\n@@")[1]).join("\n");
  write(
    `${category}.gen.ts`,
    HEADER(`the OpenPixel files in art/world/${category}/`) +
      `import type { SpriteAsset } from "../asset";\nimport type { Sprite } from "../pix";\n\n${consts}\n\n` +
      `export const SPRITES = {\n${body}\n} satisfies Record<string, SpriteAsset>;\n`,
  );
}
write(
  "loaders.gen.ts",
  HEADER("the categories that have art") +
    `import type { Category } from "../core";\nimport type { SpriteAsset } from "../asset";\n\n` +
    `export const LOADERS: Partial<Record<Category, () => Promise<{ SPRITES: Record<string, SpriteAsset> }>>> = {\n` +
    categories.map((c) => `  ${c}: () => import("./${c}.gen"),`).join("\n") +
    `\n};\n`,
);

if (warnings.length) console.warn(`Warnings:\n  ${warnings.join("\n  ")}`);
if (check && stale.length) {
  console.error(`Out of date: ${stale.join(", ")}. Run the tool without --check.`);
  process.exit(1);
}
console.log(report.join("\n"));
console.log(check ? "Up to date." : `Wrote ${outDir}/{${categories.join(",")},loaders}.gen.ts`);
