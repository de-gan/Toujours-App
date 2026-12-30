/**
 * The colouring book: every built-in page is complete and named in both
 * languages, photo conversion keeps its promises, and saving loses nothing.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { ColoringStore } from "../../src/features/coloring/client/store.ts";
import { CATEGORY_IDS, ILLUSTRATION_CATEGORY, ILLUSTRATION_IDS, REGIONS_MAX } from "../../src/features/coloring/constants.ts";
import { MIN_RADIUS, PRESETS, PRESET_IDS, convertPhoto } from "../../src/features/coloring/convert/convert.ts";
import en from "../../src/i18n/dictionaries/en.ts";
import fr from "../../src/i18n/dictionaries/fr.ts";

const DATA = "src/features/coloring/illustrations";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));

function assertPage(page, name) {
  const used = new Set();
  for (const region of page.regions) {
    used.add(region.c);
    assert.match(region.d, /^M[MLQZ0-9 .-]+Z$/, name);
    assert.ok(region.r >= MIN_RADIUS, `${name}: an area of radius ${region.r} is too small to tap`);
    assert.ok(region.x >= 0 && region.x <= page.w && region.y >= 0 && region.y <= page.h, name);
  }
  assert.equal(used.size, page.palette.length, `${name}: every colour is used, and exists`);
  assert.equal(new Set(page.palette).size, page.palette.length, `${name}: no colour twice`);
  assert.ok(page.regions.length <= REGIONS_MAX);
}

test("every illustration has its drawing, thumbnail, category and both titles", () => {
  const stats = read(`${DATA}/stats.json`);
  assert.deepEqual(readdirSync(`${DATA}/data`).sort(), ILLUSTRATION_IDS.map((id) => `${id}.json`).sort());
  for (const id of ILLUSTRATION_IDS) {
    const page = read(`${DATA}/data/${id}.json`);
    assertPage(page, id);
    assert.deepEqual(stats[id], { w: page.w, h: page.h, regions: page.regions.length, colors: page.palette.length });
    assert.ok(existsSync(`public/coloring/${id}.svg`), id);
    assert.ok(en.coloring.illustrations[id] && fr.coloring.illustrations[id], id);
  }
  for (const category of CATEGORY_IDS) {
    assert.ok(Object.values(ILLUSTRATION_CATEGORY).includes(category), `${category} is empty`);
    assert.ok(en.coloring.categories[category] && fr.coloring.categories[category]);
  }
});

/** A sun over hills, with noise: soft gradients, one strong shape, texture. */
function photo(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 24;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sun = Math.hypot(x - width * 0.5, y - height * 0.35) < width * 0.16;
      const hill = y > height * (0.68 + 0.08 * Math.sin((x / width) * 9));
      const [r, g, b] = sun ? [250, 205, 90] : hill ? [50 + (x / width) * 70, 120, 70] : [120 + (y / height) * 110, 160, 215];
      const n = noise();
      data.set([r + n, g + n, b + n, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height, channels: 4 };
}

test("a photo becomes a page within each preset's limits", () => {
  const source = photo(360, 480);
  for (const preset of PRESET_IDS) {
    const { page } = convertPhoto({ ...source, preset, colors: PRESETS[preset].colors, variation: 0 });
    assertPage(page, preset);
    assert.ok(page.regions.length >= 3 && page.regions.length <= PRESETS[preset].maxRegions, `${preset}: ${page.regions.length} areas`);
    assert.ok(page.palette.length <= PRESETS[preset].colors, preset);
    // The sun survives as one area of its own.
    const sun = page.regions.filter((region) => {
      const [r, , b] = [1, 3, 5].map((at) => parseInt(page.palette[region.c].slice(at, at + 2), 16));
      return r > 215 && b < 150;
    });
    assert.ok(sun.length >= 1 && sun.length <= 3, `${preset}: the sun is in ${sun.length} pieces`);
  }
  const again = () => convertPhoto({ ...source, preset: "standard", colors: 12, variation: 0 }).page;
  assert.deepEqual(again(), again(), "the same photo and settings give the same page");
});

/* ------------------------------------------------------------------ saving */

const area = (c) => ({ c, d: "M0 0L9 0L9 9Z", x: 5, y: 5, r: 9 });
const page = { w: 100, h: 100, palette: ["#aa0000", "#00aa00"], regions: [area(0), area(0), area(1), area(1)] };
const start = { id: "work", filled: [], round: 1, version: 1, shared: true, completedAt: null };

/** The database's rules, in memory: fills join, an old round changes nothing. */
function server(initial = start) {
  const it = {
    state: initial,
    online: true,
    calls: 0,
    put: (change) => (it.state = { ...it.state, version: it.state.version + 1, ...change }),
    save: async ({ round, add, remove }) => {
      it.calls++;
      if (!it.online) throw new Error("offline");
      if (round === it.state.round) it.put({ filled: [...new Set([...it.state.filled, ...add])].filter((i) => !remove.includes(i)) });
      return { ok: true, data: it.state };
    },
    read: async () => ({ ok: true, data: it.state }),
  };
  return it;
}

const kept = new Map();
globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };

test("only the chosen colour fills, and a finished colour moves on to the next", async () => {
  const backend = server();
  const store = new ColoringStore(page, start, backend);
  assert.equal(store.fill(2), false);
  assert.ok(store.fill(0) && store.fill(1));
  assert.equal(store.snapshot.color, 1);
  await store.flush();
  assert.equal(backend.calls, 1, "fills are saved together");
  assert.deepEqual(backend.state.filled, [0, 1]);
  store.undo();
  assert.equal(store.isFilled(1), false);
  assert.equal(store.snapshot.color, 0);
  await store.flush();
  assert.deepEqual(backend.state.filled, [0]);
  store.dispose();
});

test("fills made offline survive closing the page", async () => {
  kept.clear();
  const backend = server();
  backend.online = false;
  const store = new ColoringStore(page, start, backend);
  store.fill(0);
  await store.flush();
  assert.equal(store.snapshot.saving, "offline");
  store.dispose();

  backend.online = true;
  const later = new ColoringStore(page, backend.state, backend);
  later.resume();
  assert.ok(later.isFilled(0));
  await later.flush();
  assert.deepEqual(backend.state.filled, [0]);
  later.dispose();
});

test("both people's fills are kept, and starting over clears them for both", async () => {
  kept.clear();
  const backend = server();
  const store = new ColoringStore(page, start, backend);
  store.fill(0);
  backend.put({ filled: [2] }); // my partner, meanwhile
  await store.refresh();
  assert.ok(store.isFilled(0) && store.isFilled(2));
  await store.flush();
  assert.deepEqual([...backend.state.filled].sort(), [0, 2]);

  store.fill(1);
  backend.put({ filled: [], round: 2 });
  await store.refresh();
  assert.equal(store.snapshot.filled, 0, "fills from before the restart are dropped");
  await store.flush();
  assert.deepEqual(backend.state.filled, []);
  store.dispose();
});
