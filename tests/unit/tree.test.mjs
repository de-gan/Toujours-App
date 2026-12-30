/**
 * The growing tree: growth is continuous, permanent and the same for both
 * partners; the drawing is one tree that only ever gains; and the ids the app
 * names are the ones the migration creates.
 */
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

// The renderer's modules import each other without extensions, as the app does.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".")) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { heightAt, girthAt, ripeness } = await import("../../src/features/tree/scene/growth.ts");
const { treePicture, fitTree, rustle, SAFE } = await import("../../src/features/tree/scene/scene.ts");
const { drawTree, skeletonOf } = await import("../../src/features/tree/scene/tree.ts");
const { Pix } = await import("../../src/features/tree/pixel/pix.ts");
const { STAGE_IDS, TREE_REFUSALS } = await import("../../src/features/tree/constants.ts");
const { default: en } = await import("../../src/i18n/dictionaries/en.ts");
const { default: fr } = await import("../../src/i18n/dictionaries/fr.ts");

const sql = readFileSync("supabase/migrations/20270105120000_growing_tree.sql", "utf8");
const growth = JSON.parse(/\('growth', '(\{.*\})'\)/.exec(sql)[1]);

const only = (seed, cycles) => {
  const p = new Pix(260, 320);
  drawTree(p, 130, 290, skeletonOf(seed), growth, cycles);
  return p;
};
const box = (p) => {
  let x0 = p.w, x1 = -1, y0 = p.h, area = 0;
  for (let i = 0; i < p.c.length; i += 1) {
    if (!p.c[i]) continue;
    const x = i % p.w;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, Math.floor(i / p.w)); area += 1;
  }
  return { left: 130 - x0, right: x1 - 130, top: 290 - y0, area };
};

test("height and girth rise every single day, slower and slower, for thirty years", () => {
  let step = Infinity;
  for (let c = 1; c <= 11_000; c += 1) {
    const dh = heightAt(growth, c) - heightAt(growth, c - 1);
    assert.ok(dh > 0, `height on ${c}`);
    assert.ok(girthAt(growth, c) > girthAt(growth, c - 1), `girth on ${c}`);
    assert.ok(dh <= step + 1e-9, `height jumps on ${c}`);
    step = dh;
  }
  assert.ok(heightAt(growth, 1) - heightAt(growth, 0) < 3, "even the first night is a small step");
});

test("something not yet born has no size, and then only grows", () => {
  assert.equal(ripeness(10, 10, 50), 0);
  for (let c = 11; c < 500; c += 1) assert.ok(ripeness(c + 1, 10, 50) > ripeness(c, 10, 50));
});

test("the same seed and cycles draw the same pixels; another seed, another tree", () => {
  for (const c of [0, 40, 400]) {
    const view = { w: 200, h: 320, growth, tree: { seed: 99, cycles: c, damp: false } };
    assert.deepEqual(treePicture(view).base.c, treePicture(view).base.c);
  }
  assert.notDeepEqual(only(1, 200).c, only(2, 200).c);
});

test("over the months it is always taller and fuller, whatever the seed", () => {
  for (const seed of [1, 7, 42, 1999999999]) {
    let before = box(only(seed, 0));
    assert.ok(before.top >= 13 && before.top < 20, "a small sapling");
    for (const c of [15, 30, 60, 90, 180, 365, 730, 1460, 3650]) {
      const now = box(only(seed, c));
      assert.ok(now.top >= before.top, `seed ${seed}: shorter on ${c}`);
      assert.ok(now.area > before.area, `seed ${seed}: thinner on ${c}`);
      before = now;
    }
  }
});

test("a night is hardly seen; a month is", () => {
  const changed = (a, b) => {
    let d = 0, n = 0;
    for (let i = 0; i < a.c.length; i += 1) { if (a.c[i] || b.c[i]) n += 1; if (!a.c[i] !== !b.c[i]) d += 1; }
    return d / n;
  };
  for (const c of [200, 365, 730]) {
    const night = changed(only(7, c), only(7, c + 1));
    const month = changed(only(7, c), only(7, c + 30));
    assert.ok(night < 0.09, `night ${c}: ${night}`);
    assert.ok(month > night * 2, `month ${c}: ${month} against ${night}`);
  }
});

test("twenty different trees all stay inside what a phone shows, even after ten years", () => {
  for (let i = 0; i < 20; i += 1) {
    const b = box(only(1 + i * 97_003_111, 3650));
    assert.ok(Math.max(b.left, b.right) <= SAFE.half + 6, `seed ${i}: ${b.left} / ${b.right}`);
    assert.ok(b.top <= SAFE.above + 6, `seed ${i}: ${b.top}`);
  }
});

test("the picture fills its frame at whole device pixels, with the tree in view", () => {
  for (const [w, h, dpr] of [[320, 450, 2], [375, 540, 2], [390, 640, 3], [412, 700, 2.625], [1392, 760, 1], [1392, 760, 2], [2400, 1200, 1]]) {
    const fit = fitTree(w, h, dpr);
    const device = fit.px * dpr;
    assert.ok(Math.abs(device - Math.round(device)) < 1e-9 && device >= 1);
    assert.ok(fit.w * fit.px >= w - 1e-6 && fit.h * fit.px >= h - 1e-6, "covers the frame");
    assert.ok(fit.w >= SAFE.half * 2 && fit.h >= SAFE.above + SAFE.below, "the safe area fits");
  }
});

test("a wide screen shows more of the same place, not another one", () => {
  const tree = { seed: 7, cycles: 300, damp: false };
  const phone = treePicture({ w: 196, h: 320, growth, tree });
  const wide = treePicture({ w: 640, h: 320, growth, tree });
  const dx = wide.foot.x - phone.foot.x;
  let same = 0;
  for (let y = 0; y < 320; y += 1) for (let x = 0; x < 196; x += 1) if (phone.base.c[y * 196 + x] === wide.base.c[y * 640 + x + dx]) same += 1;
  // only the ordered dither's phase may differ
  assert.ok(same / (196 * 320) > 0.93, String(same / (196 * 320)));
});

test("the leaves stir and settle back; the ground beneath them doesn't move", () => {
  const view = { w: 200, h: 320, growth, tree: { seed: 7, cycles: 200, damp: true } };
  const picture = treePicture(view);
  const stir = rustle(picture, view);
  assert.equal(stir.frames.length, 4);
  assert.deepEqual(stir.frames[0].c, picture.base.crop(stir.x, stir.y, stir.frames[0].w, stir.frames[0].h).c);
  assert.notDeepEqual(stir.frames[1].c, stir.frames[0].c);
  assert.equal(rustle(picture, { ...view, tree: null }), null);
});

test("stages, refusals and the review page's growth match the migration", () => {
  const stages = [...sql.matchAll(/\((\d+), '([a-z-]+)', (\d+)\)/g)].map((m) => [Number(m[1]), m[2], Number(m[3])]);
  assert.deepEqual(stages.map((s) => s[1]), [...STAGE_IDS]);
  const raised = new Set([...sql.matchAll(/raise exception 'tree:([a-z_]+)'/g)].map((m) => m[1]));
  assert.deepEqual([...raised].sort(), [...TREE_REFUSALS].sort());
  const review = readFileSync("src/app/[lang]/design/tree/review.tsx", "utf8");
  assert.deepEqual(new Function(`return ${/const GROWTH = (\{.*\});/.exec(review)[1]}`)(), growth);
  assert.deepEqual(JSON.parse(/const FROM = (\[.*\]);/.exec(review)[1]), stages.map((s) => s[2]));
});

test("every stage and refusal has words in both languages, and French is typeset as French", () => {
  for (const t of [en.tree, fr.tree]) {
    for (const id of STAGE_IDS) assert.ok(t.stages[id]);
    for (const id of [...TREE_REFUSALS, "failed"]) assert.ok(t.errors[id]);
  }
  const strings = (v) => (typeof v === "string" ? [v] : Object.values(v).flatMap(strings));
  for (const s of strings(fr.tree)) {
    assert.doesNotMatch(s, /'/, s);
    assert.doesNotMatch(s, /[^\u00a0\u202f][?!;:]/, s);
  }
  assert.equal(en.nav.tree, "Tree");
  assert.equal(fr.nav.tree, "Arbre");
});
