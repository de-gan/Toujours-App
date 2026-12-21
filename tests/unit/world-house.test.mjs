/**
 * The cottage's rooms (src/features/world/scene/house.ts) keep their
 * promises: every renovation category can be tapped in every room, each tap
 * area lies inside the room, is big enough on the smallest phone, and none
 * overlaps another. And every step that waits says what it started.
 */
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as catalog from "../../src/features/world/constants.ts";
import * as house from "../../src/features/world/scene/house.ts";
import en from "../../src/features/world/i18n/en.ts";
import fr from "../../src/features/world/i18n/fr.ts";

/** At 320 × 568 the room is fitted to the frame's height: 900 units ≈ 500 px. */
const MIN_TAP = 74;

const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

for (const room of catalog.ROOM_IDS) {
  const boxes = house.roomBoxes(room);

  test(`${room}: every renovation category has a tap area`, () => {
    for (const category of catalog.HOUSE_CATEGORIES) assert.ok(house.ROOMS[room].spots[category]?.length > 0, category);
  });

  test(`${room}: every tap area lies inside the room and is big enough`, () => {
    for (const { id, box } of boxes) {
      assert.ok(box.x0 >= 0 && box.y0 >= 0 && box.x1 <= house.ROOM.width && box.y1 <= house.ROOM.height, id);
      assert.ok(box.x1 - box.x0 >= MIN_TAP && box.y1 - box.y0 >= MIN_TAP, `${id} is ${box.x1 - box.x0} × ${box.y1 - box.y0}`);
    }
  });

  test(`${room}: no two tap areas overlap`, () => {
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) assert.ok(!overlaps(a.box, b.box), `${a.id} × ${b.id}`);
    }
  });
}

test("the floor runs from the back wall to the front edge", () => {
  assert.deepEqual(house.floorPoint(0, 0), { x: house.SHELL.left, y: house.SHELL.floor });
  assert.deepEqual(house.floorPoint(1, 1), { x: house.ROOM.width, y: house.ROOM.height });
});

const migrations = readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(`supabase/migrations/${name}`, "utf8"))
  .join("\n");

test("every step that takes time has a line for when it starts, in both languages", () => {
  const rows = migrations.match(/insert into public\.world_house_projects \([^)]*\) values([\s\S]*?);\n/)[1];
  const waiting = [...rows.matchAll(/^\s*\('([a-z0-9-]+)',\s*'[a-z]+',\s*'[a-z]+',\s*\d+,\s*\d+,\s*(\d+)/gm)].filter(([, , hours]) => Number(hours) > 0).map(([, id]) => id);
  assert.ok(waiting.length > 0);
  for (const id of waiting) {
    assert.ok(en.projects[id].started, `en ${id}`);
    assert.ok(fr.projects[id].started, `fr ${id}`);
  }
});
