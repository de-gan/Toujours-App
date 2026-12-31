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
    if (specifier.startsWith("@/")) return next(new URL(`../../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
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
const { LOOKS_OF, STAGE_IDS, TREE_REFUSALS } = await import("../../src/features/tree/constants.ts");
const { default: en } = await import("../../src/i18n/dictionaries/en.ts");
const { default: fr } = await import("../../src/i18n/dictionaries/fr.ts");

const sql = readFileSync("supabase/migrations/20270105120000_growing_tree.sql", "utf8");
const growth = JSON.parse(/\('growth', '(\{.*\})'\)/.exec(sql)[1]);

const only = (seed, cycles) => {
  const p = new Pix(300, 320);
  drawTree(p, 150, 290, skeletonOf(seed), growth, cycles);
  return p;
};
const box = (p) => {
  let x0 = p.w, x1 = -1, y0 = p.h, area = 0;
  for (let i = 0; i < p.c.length; i += 1) {
    if (!p.c[i]) continue;
    const x = i % p.w;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, Math.floor(i / p.w)); area += 1;
  }
  return { left: 150 - x0, right: x1 - 150, top: 290 - y0, area };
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
  const characters = readFileSync("supabase/migrations/20270106120000_tree_characters.sql", "utf8");
  const raised = new Set([...(sql + characters).matchAll(/raise exception 'tree:([a-z_]+)'/g)].map((m) => m[1]));
  assert.deepEqual([...raised].sort(), [...TREE_REFUSALS].sort());
  const review = readFileSync("src/app/[lang]/design/tree/sample.ts", "utf8");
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

/* ------------------------------------------- the design demo's shop (a proposal) */

const DEMO = "../../src/app/[lang]/design/tree/demo/";
const { balanceAt, canBuy, dayOf, wateredBy, PACES } = await import(`${DEMO}ledger.ts`);
const { fromStream } = await import("../../src/features/tree/scene/stream.ts");
const { arrange } = await import(`${DEMO}visit.ts`);
const { POSES } = await import(`../../src/features/tree/scene/people.ts`);
const { LOOKS } = await import(`../../src/features/tree/scene/characters.ts`);
const { KINDS } = await import(`${DEMO}visitors.ts`);
const { ITEMS, SPOTS, extraOf, nextSpot, portraitOf, priceOf } = await import(`${DEMO}items.ts`);

test("the demo's days: never more than one watering a day, and back again", () => {
  for (const pace of PACES) {
    for (let day = 1; day < 800; day += 1) {
      const step = wateredBy(day, pace) - wateredBy(day - 1, pace);
      assert.ok(step === 0 || step === 1);
    }
    for (const watered of [0, 1, 45, 730]) assert.equal(wateredBy(dayOf(watered, pace), pace), watered);
  }
});

test("the demo's shop: no debt at any day, and a purchase never undoes a later one", () => {
  const pond = [{ id: "pond", at: 30, spot: 0, away: false }];
  assert.equal(balanceAt(29, pond, priceOf), 29);
  assert.equal(balanceAt(30, pond, priceOf), 5);
  assert.equal(canBuy("pond", 24, [], priceOf), false);
  assert.equal(canBuy("pond", 25, [], priceOf), true);
  assert.equal(canBuy("pond", 90, pond, priceOf), false, "already theirs");
  assert.equal(canBuy("mushrooms", 20, pond, priceOf), false, "the pond on day 30 could not be paid for");
  assert.equal(canBuy("tulips", 20, pond, priceOf), true);
});

test("the demo's things: a place for each at once, whole on a phone, and drawn", () => {
  for (const size of ["small", "large", "water", "seat", "shade"]) {
    const items = ITEMS.filter((i) => i.size === size);
    assert.ok(SPOTS[size].length > items.length, "one is always free to move to");
    const used = new Set();
    for (const item of items) {
      const at = nextSpot(item, -1, used);
      assert.ok(at >= 0);
      used.add(at);
      const [x, y] = SPOTS[size][at];
      if (size !== "water") assert.ok(fromStream(x, y) > 1.2, `${item.id} would stand in the stream`);
      assert.ok(Math.abs(x) + 6 <= SAFE.half + 3, `${item.id} would leave a phone's picture`);
    }
  }
  const plain = treePicture({ w: 200, h: 320, growth, tree: { seed: 7, cycles: 400, damp: false } });
  const same = treePicture({ w: 200, h: 320, growth, tree: { seed: 7, cycles: 400, damp: false }, extras: [] });
  assert.deepEqual(same.base.c, plain.base.c, "nothing placed changes nothing");
  for (const item of ITEMS) {
    const pix = portraitOf(item);
    assert.ok(pix.w > 4 && pix.h > 4, item.id);
    const extra = extraOf(item, 0, growth, 400, 90);
    const { base } = treePicture({ w: 200, h: 320, growth, tree: { seed: 7, cycles: 400, damp: false }, extras: [extra] });
    assert.notDeepEqual(base.c, plain.base.c, `${item.id} shows`);
  }
});

const visiting = (over = {}, placed = [], cycles = 900, phase = "day") =>
  arrange({ seed: 7, cycles, phase, growth, placed, visit: { number: 1, animals: "chance", people: "chance", pair: LOOKS, ...over } });

test("the demo's visits: the same one is always the same, and the couple come about once in four", () => {
  for (const number of [1, 2, 3]) assert.deepEqual(visiting({ number }).who, visiting({ number }).who);
  let together = 0, alone = 0;
  const met = new Set();
  for (let number = 1; number <= 600; number += 1) {
    const { who } = visiting({ number });
    if (/^The two|^One of/.test(who[0] ?? "")) together += 1;
    if (!who.length) alone += 1;
    for (const w of who) met.add(w);
  }
  assert.ok(together > 110 && together < 210, String(together));
  assert.ok(alone > 0 && alone < 60, String(alone));
  for (const k of KINDS.filter((q) => q.phases.includes("day"))) assert.ok(met.has(k.name), `${k.id} never comes`);
  assert.deepEqual(visiting({ people: "none", animals: "none" }).extras, []);
  assert.deepEqual(visiting({ people: "none", animals: "all" }, [], 0).who, [], "nothing comes to bare earth");
});

test("the demo's people and animals are drawn, and what moves stays inside its box", () => {
  const placed = ITEMS.map((item) => ({ item, spot: ITEMS.filter((i) => i.size === item.size).indexOf(item), age: 90 }));
  for (const seed of [7, 42]) {
    for (const pose of POSES) {
      const { extras, who } = arrange({ seed, cycles: 900, phase: "night", growth, placed, visit: { number: 3, animals: "all", people: pose.id, pair: LOOKS } });
      assert.equal(who[0], pose.says);
      const picture = treePicture({ w: 240, h: 320, growth, tree: { seed, cycles: 900, damp: false }, extras });
      const ids = picture.overlays.map((o) => o.id);
      assert.equal(new Set(ids).size, ids.length, "every moving thing has its own name");
      for (const o of picture.overlays.filter((q) => q.id !== "stream")) {
        // whatever the frame, its rim is the still picture's
        const still = picture.base.crop(o.x, o.y, o.frames[0].w, o.frames[0].h);
        for (const [n, f] of o.frames.entries()) for (let x = 0; x < f.w; x += 1) assert.equal(f.c[x], still.c[x], `${pose.id}: ${o.id} is cut off at the top in frame ${n}`);
        for (const f of o.frames) for (let y = 0; y < f.h; y += 1) for (const x of [0, f.w - 1]) assert.equal(f.c[y * f.w + x], still.c[y * f.w + x], `${pose.id}: ${o.id} is cut off at the side`);
      }
    }
  }
});

test("characters: every choice can be seen, whole, on anybody", async () => {
  const C = await import("../../src/features/tree/scene/characters.ts");
  const choices = LOOKS_OF;
  const base = { ...LOOKS[0], hair: "short", outfit: "skirt" };
  for (const [part, options] of Object.entries(choices)) {
    const drawn = new Set(options.map((o) => C.portrait({ ...base, [part]: o }).c.join()));
    assert.equal(drawn.size, options.length, `two of the ${part} choices look the same`);
  }
  for (const gender of LOOKS_OF.gender) for (const hair of LOOKS_OF.hair) for (const outfit of LOOKS_OF.outfit) {
    const p = C.portrait({ ...base, gender, hair, outfit });
    // room all round: nothing is cut off by the edge of its picture
    for (let x = 0; x < p.w; x += 1) assert.equal(p.get(x, 0) + p.get(x, p.h - 1), 0, `${hair}, ${outfit}`);
    for (let y = 0; y < p.h; y += 1) assert.equal(p.get(0, y) + p.get(p.w - 1, y), 0, `${hair}, ${outfit}`);
  }
  assert.equal(LOOKS[1].hair, "bald");
  assert.equal(LOOKS[0].hair, "braids");
});

test("the characters' choices are the ones the database accepts, each with a name in both languages", () => {
  const migrations = ["20270106120000_tree_characters", "20270107120000_tree_buzz_cut"].map((m) => readFileSync(`supabase/migrations/${m}.sql`, "utf8")).join();
  // the latest list is the one that holds
  const accepted = (column) => [...[...migrations.matchAll(new RegExp(`check \\(${column} in \\(([^)]*)\\)`, "g"))].at(-1)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const [part, options] of Object.entries(LOOKS_OF)) {
    assert.deepEqual(accepted(part === "hairColour" ? "hair_colour" : part), [...options], part);
    for (const t of [en.tree, fr.tree]) assert.deepEqual(Object.keys(t.looks[part]), [...options], part);
  }
});

test("the two of you on the live page: the same for both, now and then, and alone until your partner has chosen", async () => {
  const { companyAt } = await import("../../src/features/tree/scene/people.ts");
  const at = (more) => companyAt({ seed: 42, cycles: 400, growth, today: "2027-01-05", phase: "day", looks: LOOKS, always: false, ...more });
  assert.equal(at({ looks: [], always: true }), null);
  let there = 0;
  const met = new Set();
  for (let d = 0; d < 400; d += 1) {
    const today = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);
    for (const phase of ["day", "evening", "night"]) {
      const who = at({ today, phase });
      assert.equal(who?.pose.id, at({ today, phase })?.pose.id, "looking again changes nothing");
      if (who) { there += 1; met.add(who.pose.id); }
    }
  }
  assert.ok(there > 220 && there < 430, String(there));
  assert.deepEqual([...met].sort(), ["lying", "sitting", "stream", "watering"]);
  for (const id of met) for (const t of [en.tree, fr.tree]) assert.ok(t.people[id]);
  for (const cycles of [0, 40, 100, 900]) for (const looks of [LOOKS, [LOOKS[1]]]) {
    const who = at({ cycles, looks, always: true });
    assert.ok(who, "someone who has just chosen is always there");
    assert.ok(treePicture({ w: 240, h: 320, growth, tree: { seed: 42, cycles, damp: false }, extras: who.extras }).overlays.length);
  }
});
