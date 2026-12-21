/**
 * The Meadow's geometry (src/features/world/scene/meadow.ts) keeps its
 * promises: every tap area is inside the scene, none overlaps another, each
 * is big enough on the smallest phone, and each plot has exactly the slots
 * the database gives it.
 */
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as catalog from "../../src/features/world/constants.ts";
import * as meadow from "../../src/features/world/scene/meadow.ts";

const migrations = readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(`supabase/migrations/${name}`, "utf8"))
  .join("\n");

const boxes = meadow.allTapBoxes();

test("every tap area lies inside the scene", () => {
  for (const { id, box } of boxes) {
    assert.ok(box.x0 >= 0 && box.y0 >= 0 && box.x1 <= meadow.SCENE.width && box.y1 <= meadow.SCENE.height, id);
  }
});

test("no two tap areas overlap", () => {
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) assert.ok(!meadow.overlaps(a.box, b.box), `${a.id} × ${b.id}`);
  }
});

test("a locked plot's single tap area overlaps nothing but its own slots", () => {
  for (const [plotId, plot] of Object.entries(meadow.PLOTS)) {
    const whole = meadow.plotBox(plot);
    for (const { id, box } of boxes) {
      if (id.startsWith(`${plotId}#`)) continue;
      assert.ok(!meadow.overlaps(whole, box), `${plotId} × ${id}`);
    }
  }
});

test("every tap area is at least 44px on the smallest phone", () => {
  for (const { id, box } of boxes) {
    assert.ok(box.x1 - box.x0 >= meadow.MIN_TAP && box.y1 - box.y0 >= meadow.MIN_TAP, id);
  }
});

test("every plot, slot and spot the app knows is drawn", () => {
  assert.deepEqual(Object.keys(meadow.PLOTS).sort(), [...catalog.PLOT_IDS].sort());
  assert.deepEqual(Object.keys(meadow.DECOR_SLOTS).sort(), [...catalog.SLOT_IDS].sort());
  assert.deepEqual(Object.keys(meadow.SPOTS).sort(), [...catalog.SPOT_IDS].sort());
});

test("each plot has as many slots as its seeded capacity, and the same kind", () => {
  const rows = migrations.match(/insert into public\.world_plots \([^)]*\) values([\s\S]*?);\n/)[1];
  for (const [, id, kind, capacity] of rows.matchAll(/\('([a-z0-9-]+)',\s*'[a-z]+',\s*'([a-z]+)',\s*(\d+)/g)) {
    assert.equal(meadow.PLOTS[id].slots.length, Number(capacity), id);
    assert.equal(meadow.PLOTS[id].kind, kind, id);
  }
});

test("the seeded discoveries hide only at spots the scene draws", () => {
  const rows = migrations.match(/insert into public\.world_discoveries \([^)]*\) values([\s\S]*?);\n/)[1];
  const spots = [...rows.matchAll(/array\[([^\]]*)\]/g)]
    .filter(([, list]) => !/'day'|'evening'|'night'/.test(list))
    .flatMap(([, list]) => [...list.matchAll(/'([a-z-]+)'/g)].map(([, spot]) => spot));
  assert.ok(spots.length >= catalog.DISCOVERY_IDS.length);
  for (const spot of spots) assert.ok(catalog.SPOT_IDS.includes(spot), spot);
});
