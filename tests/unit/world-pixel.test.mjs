/**
 * The pixel-art rendering foundation (src/features/world/pixel/) keeps its
 * promises: a total, stable depth order; transforms that move whole pixels
 * and nothing else; scaling by whole device pixels only; touch targets of
 * 44 px; one palette with no duplicate colours; and imported art that is up
 * to date with its OpenPixel sources and filed by known categories.
 *
 * Only modules without relative imports are loaded here (Node strips their
 * types); the compositor itself is checked on /design/pixel.
 */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as core from "../../src/features/world/pixel/core.ts";
import * as palette from "../../src/features/world/pixel/palette.ts";

test("layers stack back to front, and the depth band sorts by foot row", () => {
  const sorted = core.sortByDepth([
    { id: "fx", layer: "effects", x: 0, y: 0 },
    { id: "bird", layer: "creatures", x: 10, y: 150 },
    { id: "rose", layer: "plants", x: 10, y: 154 },
    { id: "bench", layer: "objects", x: 10, y: 140 },
    { id: "lily", layer: "groundDecor", x: 0, y: 300 },
    { id: "pond", layer: "ground", x: 0, y: 400 },
    { id: "front", layer: "foreground", x: 0, y: 0 },
  ]);
  assert.deepEqual(sorted.map((d) => d.id), ["pond", "lily", "bench", "bird", "rose", "front", "fx"]);
  // the bird steps in front of the rose once its foot is below the rose's
  const ahead = core.sortByDepth([{ id: "bird", layer: "creatures", x: 10, y: 158 }, { id: "rose", layer: "plants", x: 10, y: 154 }]);
  assert.deepEqual(ahead.map((d) => d.id), ["rose", "bird"]);
});

test("on one row: objects, plants, creatures; then z, then x, then insertion order", () => {
  const row = [
    { id: "c", layer: "creatures", x: 0, y: 10 },
    { id: "p", layer: "plants", x: 0, y: 10 },
    { id: "o2", layer: "objects", x: 5, y: 10 },
    { id: "o1", layer: "objects", x: 1, y: 10 },
    { id: "oz", layer: "objects", x: 0, y: 10, z: 1 },
    { id: "a", layer: "foreground", x: 3, y: 0 },
    { id: "b", layer: "foreground", x: 3, y: 0 },
  ];
  assert.deepEqual(core.sortByDepth(row).map((d) => d.id), ["o1", "o2", "oz", "p", "c", "a", "b"]);
  // stable and total: sorting a shuffled copy gives the same order for distinct keys
  const shuffled = [row[4], row[2], row[0], row[3], row[1]];
  assert.deepEqual(core.sortByDepth(shuffled).map((d) => d.id), ["o1", "o2", "oz", "p", "c"]);
});

test("every transform is a whole-pixel permutation onto its new size", () => {
  const [w, h] = [5, 3];
  for (const t of core.TRANSFORMS) {
    const size = core.transformedSize(t, w, h);
    const seen = new Set();
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = core.transformPoint(t, x, y, w, h);
        assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y), t);
        assert.ok(p.x >= 0 && p.y >= 0 && p.x < size.w && p.y < size.h, `${t} (${x}, ${y})`);
        seen.add(`${p.x},${p.y}`);
      }
    }
    assert.equal(seen.size, w * h, t);
  }
});

test("transforms compose as they should", () => {
  const apply = (t, pt, size) => ({ pt: core.transformPoint(t, pt.x, pt.y, size.w, size.h), size: core.transformedSize(t, size.w, size.h) });
  const start = { pt: { x: 1, y: 0 }, size: { w: 4, h: 2 } };
  let s = start;
  for (let i = 0; i < 4; i += 1) s = apply("rot90", s.pt, s.size);
  assert.deepEqual(s, start, "four quarter turns");
  s = apply("rot90", start.pt, start.size);
  s = apply("rot270", s.pt, s.size);
  assert.deepEqual(s, start, "a turn and its inverse");
  for (const t of ["flipX", "flipY", "rot180"]) {
    const twice = apply(t, apply(t, start.pt, start.size).pt, start.size);
    assert.deepEqual(twice, start, `${t} twice`);
  }
  // a quarter turn is clockwise: the top-left pixel goes to the top right
  assert.deepEqual(core.transformPoint("rot90", 0, 0, 4, 2), { x: 1, y: 0 });
});

test("scenes scale by whole device pixels only, never below one", () => {
  for (const dpr of [1, 1.5, 2, 2.625, 3]) {
    for (const [fw, fh] of [[1440, 810], [1328, 747], [375, 520], [320, 400], [100, 50]]) {
      for (const pan of [false, true]) {
        const css = core.fitScale(fw, fh, core.ART_W, core.ART_H, dpr, pan);
        const device = css * dpr;
        assert.ok(Math.abs(device - Math.round(device)) < 1e-9 && device >= 1, `${fw}×${fh} @${dpr}`);
        if (Math.round(device) > 1) {
          assert.ok(core.ART_H * css <= fh + 1e-9, "fits the height");
          if (!pan) assert.ok(core.ART_W * css <= fw + 1e-9, "fits the width");
        }
      }
    }
  }
  assert.equal(core.shouldPan(375, 600, core.ART_W, core.ART_H), true);
  assert.equal(core.shouldPan(1440, 810, core.ART_W, core.ART_H), false);
});

test("a touch target is at least 44 CSS px at any scale", () => {
  for (const px of [0.5, 1, 1.333, 2, 3, 4.5]) assert.ok(core.minTouchArt(px) * px >= core.MIN_TOUCH, String(px));
});

test("one art pixel is four scene units, and the art is a quarter of the scene", () => {
  assert.equal(core.toArt(1600), core.ART_W);
  assert.equal(core.toArt(900), core.ART_H);
  assert.equal(core.toArt(430), 108);
});

test("the palette: well-formed names, no colour twice, fits an index byte", () => {
  assert.ok(palette.PALETTE_SIZE <= 256);
  for (const n of palette.NAMES) assert.match(n, /^[a-z]+[0-9]$/);
  assert.equal(new Set(palette.NAMES).size, palette.NAMES.length);
  assert.equal(new Set(palette.DAY_HEX).size, palette.DAY_HEX.length, "a day colour appears twice");
  for (const h of palette.DAY_HEX) assert.match(h, /^#[0-9a-f]{6}$/);
});

test("the imported art is filed by known categories and scales", () => {
  const manifest = JSON.parse(readFileSync("art/world/manifest.json", "utf8"));
  const loaders = readFileSync("src/features/world/pixel/sprites/loaders.gen.ts", "utf8");
  for (const a of manifest.assets) {
    assert.ok(core.CATEGORIES.includes(a.category), `${a.id}: ${a.category}`);
    assert.ok(core.SCALES.includes(a.scale), `${a.id}: ${a.scale}`);
    assert.match(loaders, new RegExp(`${a.category}: \\(\\) => import\\("\\./${a.category}\\.gen"\\)`), a.category);
  }
});

test("the generated sprites match their OpenPixel sources (npm run art:check)", () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "scripts/world-art/import-sprites.mts", "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
