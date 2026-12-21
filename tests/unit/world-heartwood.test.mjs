/**
 * The Grove's geometry (src/features/world/scene/heartwood.ts) keeps its
 * promises: the tap areas (the tree and the three find spots) lie inside
 * the scene, never overlap, and are big enough on the smallest phone; the
 * spots are the database's; every placed change is a real milestone; and
 * each stage's tree reaches higher and wider than the last.
 */
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as catalog from "../../src/features/world/constants.ts";
import * as grove from "../../src/features/world/scene/heartwood.ts";

const migrations = readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(`supabase/migrations/${name}`, "utf8"))
  .join("\n");

const boxes = [{ id: "tree", box: grove.TREE_TAP }, ...Object.entries(grove.GROVE_SPOTS).map(([id, box]) => ({ id, box }))];
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

test("every tap area lies inside the scene and is big enough to tap", () => {
  for (const { id, box } of boxes) {
    assert.ok(box.x0 >= 0 && box.y0 >= 0 && box.x1 <= grove.GROVE_SCENE.width && box.y1 <= grove.GROVE_SCENE.height, id);
    assert.ok(box.x1 - box.x0 >= grove.GROVE_MIN_TAP && box.y1 - box.y0 >= grove.GROVE_MIN_TAP, `${id} is too small`);
  }
});

test("no two tap areas overlap", () => {
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) assert.ok(!overlaps(a.box, b.box), `${a.id} × ${b.id}`);
  }
});

test("the find spots are exactly the ones heartwood_find accepts", () => {
  assert.deepEqual(Object.keys(grove.GROVE_SPOTS).sort(), [...catalog.GROVE_SPOT_IDS].sort());
  for (const spot of catalog.GROVE_SPOT_IDS) assert.ok(migrations.includes(`'${spot}'`), `${spot} is not in the migrations`);
});

test("every placed change is a milestone, and inside the scene", () => {
  for (const [id, place] of Object.entries(grove.FEATURE_PLACES)) {
    assert.ok(catalog.isHeartwoodMilestoneId(id), id);
    assert.ok(place.x >= 0 && place.x <= grove.GROVE_SCENE.width && place.base <= grove.GROVE_SCENE.height, id);
  }
});

test("each stage's tree is taller and wider than the last, and its crown stays in the scene", () => {
  let last = null;
  for (const stage of catalog.HEARTWOOD_STAGES) {
    const a = grove.TREE_ANCHORS[stage];
    assert.ok(a.crownTop >= 0 && a.crown.cx - a.crown.rx >= 0 && a.crown.cx + a.crown.rx <= grove.GROVE_SCENE.width, `stage ${stage}`);
    if (last) {
      assert.ok(a.crownTop < last.crownTop, `stage ${stage} is not taller`);
      assert.ok(a.crown.rx > last.crown.rx, `stage ${stage} is not wider`);
    }
    last = a;
  }
});

test("the tree's tap area covers its trunk at every stage", () => {
  assert.ok(grove.TREE_TAP.x0 < grove.TREE.cx && grove.TREE_TAP.x1 > grove.TREE.cx);
  assert.ok(grove.TREE_TAP.y1 >= grove.TREE.base && grove.TREE_TAP.y0 <= grove.TREE_ANCHORS[1].crownTop + 40);
});

test("the Grove's places: inside the scene, big enough, and never overlapping at any stage", () => {
  assert.ok(grove.GROVE_PLACE_TAP >= grove.GROVE_MIN_TAP);
  assert.deepEqual(Object.keys(grove.GROVE_PLACE_FROM).sort(), [...catalog.GROVE_PLACE_IDS].sort());
  for (const stage of catalog.HEARTWOOD_STAGES) {
    const items = [...boxes];
    for (const place of catalog.GROVE_PLACE_IDS) {
      if (grove.GROVE_PLACE_FROM[place] > stage) continue;
      items.push({ id: place, box: grove.grovePlaceBox(place, stage) });
      // Never under the bottom navigation (a phone's, centred; a desktop's, bottom left).
      assert.ok(grove.grovePlace(place, stage).y <= 790, `stage ${stage}: ${place} is too low`);
    }
    for (const [i, a] of items.entries()) {
      assert.ok(a.box.x0 >= 0 && a.box.y0 >= 0 && a.box.x1 <= grove.GROVE_SCENE.width && a.box.y1 <= grove.GROVE_SCENE.height, `stage ${stage}: ${a.id}`);
      for (const b of items.slice(i + 1)) assert.ok(!overlaps(a.box, b.box), `stage ${stage}: ${a.id} × ${b.id}`);
    }
  }
});

test("no moment, visitor or secret uses a place before the stage its milestone comes at", () => {
  const stageOf = new Map();
  const milestones = migrations.match(/insert into public\.world_heartwood_milestones \([^)]*\) values([\s\S]*?);\n/)[1];
  for (const [, id, stage] of milestones.matchAll(/^\s*\('([a-z-]+)',\s*(\d)/gm)) stageOf.set(id, Number(stage));
  const rows = [];
  for (const table of ["world_grove_moments", "world_grove_creatures"]) {
    const block = migrations.match(new RegExp(`insert into public\\.${table} \\([^)]*\\) values([\\s\\S]*?);\\n`))[1];
    for (const [, id, milestone, spots] of block.matchAll(/^\s*\('([a-z-]+)',\s*(?:'[a-z]+',\s*)?(null|'[a-z-]+'),\s*array\[([^\]]*)\]/gm)) {
      rows.push({ id, milestone: milestone === "null" ? null : milestone.slice(1, -1), spots: [...spots.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]) });
    }
  }
  const secrets = migrations.match(/insert into public\.world_grove_secrets \([^)]*\) values([\s\S]*?);\n/)[1];
  for (const [, id, milestone, spot] of secrets.matchAll(/^\s*\('([a-z-]+)',\s*'([a-z-]+)',\s*'[^']*',\s*'([a-z-]+)'/gm)) rows.push({ id, milestone, spots: [spot] });
  assert.equal(rows.length, 23);
  for (const row of rows) {
    const from = row.milestone ? stageOf.get(row.milestone) : 1;
    assert.ok(from, `${row.id}: unknown milestone ${row.milestone}`);
    for (const spot of row.spots) assert.ok(grove.GROVE_PLACE_FROM[spot] <= from, `${row.id} at ${spot} from stage ${from}`);
  }
});

test("a visitor sharing a place with a moment or a secret is laid out beside it, clear of everything else", () => {
  // A day has one visitor, and moments and secrets each keep to their own places: only a visitor can share one.
  const spotsOf = (table, pattern) => {
    const block = migrations.match(new RegExp(`insert into public\\.${table} \\([^)]*\\) values([\\s\\S]*?);\\n`))[1];
    return [...block.matchAll(pattern)].flatMap((m) => [...m[1].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]));
  };
  const visitors = new Set(spotsOf("world_grove_creatures", /^\s*\('[a-z-]+',\s*'[a-z-]+',\s*array\[([^\]]*)\]/gm));
  const others = [
    ...spotsOf("world_grove_moments", /^\s*\('[a-z-]+',\s*'[a-z]+',\s*(?:null|'[a-z-]+'),\s*array\[([^\]]*)\]/gm),
    ...spotsOf("world_grove_secrets", /^\s*\('[a-z-]+',\s*'[a-z-]+',\s*'[^']*',\s*('[a-z-]+')/gm),
  ];
  const shared = [...new Set(others.filter((spot) => visitors.has(spot)))];
  assert.ok(shared.length >= 3, shared.join());
  for (const stage of catalog.HEARTWOOD_STAGES) {
    const open = catalog.GROVE_PLACE_IDS.filter((p) => grove.GROVE_PLACE_FROM[p] <= stage);
    for (const place of shared.filter((p) => open.includes(p))) {
      const [first, second] = grove.groveLayout([place, place], stage);
      assert.deepEqual(first, grove.grovePlaceBox(place, stage));
      const rest = [...boxes.map((b) => b.box), ...open.filter((p) => p !== place).map((p) => grove.grovePlaceBox(p, stage))];
      const label = `stage ${stage}: ${place}`;
      assert.ok(!overlaps(second, first) && !rest.some((o) => overlaps(o, second)), label);
      assert.ok(second.x0 >= 0 && second.y0 >= 0 && second.x1 <= grove.GROVE_SCENE.width && (second.y0 + second.y1) / 2 <= 790, label);
    }
  }
});

test("each milestone's stage matches the migration; the special ones are the last five", () => {
  const block = migrations.match(/insert into public\.world_heartwood_milestones \([^)]*\) values([\s\S]*?);\n/)[1];
  const rows = [...block.matchAll(/^\s*\('([a-z-]+)',\s*(\d),\s*\d+,\s*\d+,\s*'([^']*)'/gm)];
  assert.equal(rows.length, catalog.HEARTWOOD_MILESTONE_IDS.length);
  for (const [, id, stage] of rows) assert.equal(catalog.HEARTWOOD_MILESTONE_STAGE[id], Number(stage), id);
  const special = rows.filter(([, , , requirement]) => requirement !== "{}").map(([, id]) => id);
  assert.deepEqual([...catalog.HEARTWOOD_SPECIAL_MILESTONES].sort(), special.sort());
});

