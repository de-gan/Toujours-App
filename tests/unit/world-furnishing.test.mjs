/**
 * Furnishing the house: the catalog in the migration, the drawings and the
 * editor's rules agree. Grids and their shelves match the scene; every type
 * has a height and as many surface spots as the database gives it; every
 * preset and every renovation gift fits its room; and the client's fit
 * rules (src/features/world/house/grid.ts) refuse what house_arrange
 * refuses (supabase/tests/world/07_furnishing.sql), with the same codes.
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as constants from "../../src/features/world/constants.ts";
import * as grid from "../../src/features/world/house/grid.ts";
import * as scene from "../../src/features/world/scene/house.ts";
import { PRESETS, PRESET_IDS } from "../../src/features/world/scene/house-presets.ts";
import { DEFAULT_MATERIALS, SWATCHES } from "../../src/features/world/art/house/materials.ts";
import en from "../../src/features/world/i18n/en.ts";
import fr from "../../src/features/world/i18n/fr.ts";

// The furnishing migration, and the pieces life in the house added (20261230120000).
const sql = ["20261229120000_world_house_furnishing.sql", "20261230120000_world_house_life.sql"]
  .map((f) => readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), "utf8"))
  .join("\n");

// ------------------------------------------------------------ the migration's seeds

const grids = Object.fromEntries(
  [...sql.matchAll(/update public\.world_rooms set grid = '(\{.*?\})' where id = '(\w+)';/g)].map((m) => [m[2], JSON.parse(m[1])]),
);

const types = Object.fromEntries(
  [
    ...sql.matchAll(
      /\('([a-z-]+)',\s*'(\w+)',\s*'(\w+)',\s*(\d+), (\d+), (true|false),\s*(true|false),\s*(true|false),\s*(\d+), (true|false),\s*'(\{[^']*\})',\s*(null|'\{[^']*\}'),\s*(\d+),\s*'(\{[^']*\})',\s*(\d+)\)/g,
    ),
  ].map((m) => {
    const rooms = m[12] === "null" ? null : m[12].slice(2, -2).split(",");
    return [
      m[1],
      {
        id: m[1],
        category: m[2],
        layer: m[3],
        w: Number(m[4]),
        d: Number(m[5]),
        backed: m[6] === "true",
        tall: m[7] === "true",
        flip: m[8] === "true",
        surfaces: Number(m[9]),
        glow: m[10] === "true",
        materials: JSON.parse(m[11]),
        rooms,
        cost: Number(m[13]),
        requirement: JSON.parse(m[14]),
        sort: Number(m[15]),
      },
    ];
  }),
);

const swatches = Object.fromEntries([...sql.matchAll(/\('([a-z-]+)',\s+'(wood|fabric|paint|metal|ceramic)',\s+'(\{[^']*\})', (\d+)\)/g)].map((m) => [m[1], m[2]]));

const gives = Object.fromEntries(
  [...sql.matchAll(/update public\.world_house_projects set gives =\s*'(\[.*?\])'\s*where id = '([a-z-]+)';/g)].map((m) => [m[2], JSON.parse(m[1])]),
);

const roomOfGift = { "living-door": "living", "living-armchair": "living", "kitchen-table": "kitchen", "kitchen-details": "kitchen", "bedroom-bed": "bedroom" };

test("the migration's seeds were read", () => {
  assert.deepEqual(Object.keys(grids).sort(), [...constants.ROOM_IDS].sort());
  assert.ok(Object.keys(types).length >= 50, `${Object.keys(types).length} types`);
  assert.equal(Object.keys(swatches).length, 26);
  assert.deepEqual(Object.keys(gives).sort(), Object.keys(roomOfGift).sort());
});

test("every furnishing and swatch in the database is known to the app, and the other way round", () => {
  assert.deepEqual(Object.keys(types).sort(), [...constants.FURNISHING_IDS].sort());
  assert.deepEqual(Object.keys(swatches).sort(), [...constants.SWATCH_IDS].sort());
  for (const t of Object.values(types)) assert.ok(constants.FURNISHING_CATEGORIES.includes(t.category), t.id);
});

test("every swatch has its colours; every piece's own materials are of its parts' families", () => {
  for (const id of constants.SWATCH_IDS) assert.ok(SWATCHES[id]?.main && SWATCHES[id].shade && SWATCHES[id].light, id);
  for (const t of Object.values(types)) {
    const defaults = DEFAULT_MATERIALS[t.id];
    assert.deepEqual(Object.keys(defaults).sort(), Object.keys(t.materials).sort(), `${t.id}: default parts`);
    for (const [part, swatch] of Object.entries(defaults)) assert.equal(swatches[swatch], t.materials[part], `${t.id}.${part}: ${swatch}`);
  }
});

test("every floor and surface piece has a height; spots match surfaces", () => {
  for (const t of Object.values(types)) {
    if (t.layer === "floor" || t.layer === "surface") assert.ok(scene.FURNISHING_HEIGHT[t.id] > 0, `${t.id} height`);
    const spots = scene.FURNISHING_SPOTS[t.id] ?? [];
    assert.equal(spots.length, t.surfaces, `${t.id}: ${spots.length} spots for ${t.surfaces} surfaces`);
  }
});

test("each room's shelves and window match the drawing", () => {
  for (const room of constants.ROOM_IDS) {
    const g = grids[room];
    const drawn = scene.SHELF_SPOTS[room];
    assert.deepEqual(Object.keys(g.shelves).sort(), Object.keys(drawn).sort(), `${room} shelves`);
    for (const [id, s] of Object.entries(g.shelves)) assert.equal(drawn[id].length, s.spots, `${room}.${id} spots`);
    assert.equal(g.window, !!scene.WINDOW_FRAMES[room], `${room} window`);
  }
});

test("every place on the grid lies inside the room", () => {
  for (const room of constants.ROOM_IDS) {
    const g = parsedGrid(room);
    for (let c = 0; c < g.floor.cols; c += 1)
      for (let r = 0; r < g.floor.rows; r += 1) {
        for (const pair of scene.floorCellPolygon(g, c, r).split(" ")) {
          const [x, y] = pair.split(",").map(Number);
          assert.ok(x >= -1 && x <= scene.ROOM.width + 1 && y >= scene.SHELL.floor - 1 && y <= scene.ROOM.height + 1, `${room} floor ${c},${r}`);
        }
      }
    for (let c = 0; c < g.wall.cols; c += 1)
      for (let r = 0; r < g.wall.rows; r += 1) {
        const rect = scene.wallRect(g, c, r);
        assert.ok(rect.x >= scene.SHELL.left - 1 && rect.x + rect.width <= scene.SHELL.right + 1 && rect.y >= scene.SHELL.top && rect.y + rect.height <= scene.SHELL.floor, `${room} wall ${c},${r}`);
      }
  }
});

// ------------------------------------------------------------ fitting

function parsedGrid(room) {
  const g = grids[room];
  return { ...g, blocked: { floor: g.blocked.floor ?? [], wall: g.blocked.wall ?? [] }, until: (g.until ?? []).map((u) => ({ project: u.project, floor: u.floor ?? [], wall: u.wall ?? [] })), shelves: Object.fromEntries(Object.entries(g.shelves).map(([k, v]) => [k, { spots: v.spots, project: v.project ?? null }])) };
}

/** A room with everything restored, and pieces whose types the test names by id. */
function context(room, pieces, { ready = "all", windowReady = true, open = Object.keys(swatches) } = {}) {
  const projects = new Set(ready === "all" ? constants.PROJECT_IDS : ready);
  return {
    room,
    grid: parsedGrid(room),
    typeOf: (id) => types[pieces[id] ?? id],
    ready: projects,
    windowReady,
    swatchOpen: new Set(open),
    familyOf: (s) => swatches[s],
  };
}

const at = (id, layer, col, row, extra = {}) => ({ id, layer, col, row, flipped: false, parent: null, shelf: null, spot: null, materials: {}, ...extra });
const on = (id, parent, spot) => ({ id, layer: "surface", col: null, row: null, flipped: false, parent, shelf: null, spot, materials: {} });
const shelf = (id, name, spot) => ({ id, layer: "surface", col: null, row: null, flipped: false, parent: null, shelf: name, spot, materials: {} });
const window = (id) => ({ id, layer: "window", col: null, row: null, flipped: false, parent: null, shelf: null, spot: null, materials: {} });

test("what each renovation step gives fits where it stood", () => {
  const byRoom = {};
  for (const [project, list] of Object.entries(gives)) {
    const room = roomOfGift[project];
    for (const [i, g] of list.entries()) (byRoom[room] ??= []).push({ ...at(`${project}-${i}`, g.layer, g.col, g.row, { flipped: !!g.flipped }), type: g.type });
  }
  for (const [room, items] of Object.entries(byRoom)) {
    const pieces = Object.fromEntries(items.map((x) => [x.id, x.type]));
    assert.equal(grid.checkArrangement(items, context(room, pieces)), null, room);
  }
});

test("every preset fits its room in full when you own everything", () => {
  for (const room of constants.ROOM_IDS) {
    for (const preset of PRESETS[room]) {
      assert.ok(PRESET_IDS.includes(preset.id));
      const owned = preset.pieces.map((p, i) => ({ id: `${preset.id}-${i}`, type: p.type, room: null, materials: {} }));
      const pieces = Object.fromEntries(owned.map((o) => [o.id, o.type]));
      const out = grid.applyPreset(preset.pieces, owned, context(room, pieces));
      assert.equal(out.length, preset.pieces.length, `${room}/${preset.id}: ${out.length} of ${preset.pieces.length}`);
      for (const p of preset.pieces) assert.ok(!types[p.type].rooms || types[p.type].rooms.includes(room), `${room}/${preset.id}: ${p.type}`);
    }
    // The first is the room as restored.
    assert.equal(PRESETS[room][0].id, "as-restored");
  }
});

test("a preset leaves out what you don't own and keeps going", () => {
  const preset = PRESETS.living.find((p) => p.id === "by-the-fire");
  const owned = [
    { id: "shelf", type: "bookshelf-tall", room: "living", materials: {} },
    { id: "chair", type: "armchair-wingback", room: "living", materials: { primary: "rose" } },
    { id: "vase", type: "vase-ceramic", room: null, materials: {} },
  ];
  const out = grid.applyPreset(preset.pieces, owned, context("living", { shelf: "bookshelf-tall", chair: "armchair-wingback", vase: "vase-ceramic" }));
  // The vase stands on the coffee table, which you don't have: left out.
  assert.deepEqual(out.map((p) => p.id).sort(), ["chair", "shelf"]);
  assert.deepEqual(out.find((p) => p.id === "chair").materials, { primary: "rose" });
});

const LIVING = { bk: "bookshelf-tall", chair: "armchair-wingback", settee: "settee-linen", tbl: "table-coffee", vase: "vase-ceramic", vase2: "vase-bud", bed: "bed-brass", curt: "curtains-linen", art: "painting-still-life" };
const base = [at("bk", "floor", 2, 0), at("chair", "floor", 1, 2)];
const check = (items, opts) => grid.checkArrangement(items, context("living", LIVING, opts));

test("fit rules refuse what the database refuses, with its codes", () => {
  assert.equal(check(base), null);
  assert.equal(check([...base, at("settee", "floor", 2, 2)]), "slot_taken", "overlap");
  assert.equal(check([...base, at("settee", "floor", 4, 0)]), "invalid_slot", "the hearth");
  assert.equal(check([...base, at("settee", "floor", 11, 2)]), "invalid_slot", "bounds");
  assert.equal(check([at("bk", "floor", 7, 1)]), "not_eligible", "backed");
  assert.equal(check([at("bk", "floor", 7, 0)]), "invalid_slot", "tall at the window");
  assert.equal(check([...base, at("settee", "floor", 6, 2, { flipped: true })]), "invalid_input", "no flip");
  assert.equal(check([...base, at("settee", "wall", 6, 0)]), "invalid_input", "layer");
  assert.equal(check([...base, at("bed", "floor", 7, 1)]), "not_eligible", "room");
  assert.equal(check([...base, ...base]), "invalid_input", "twice");
  assert.equal(check([...base, at("ghost", "floor", 7, 1)]), "not_found", "not the world's");
  assert.equal(check([...base, at("settee", "floor", 6, 2, { materials: { primary: "oak" } })]), "not_eligible", "family");
  assert.equal(check([...base, at("settee", "floor", 6, 2, { materials: { tertiary: "rose" } })]), "not_eligible", "part");
  assert.equal(check([...base, at("settee", "floor", 6, 2, { materials: { primary: "midnight" } })], { open: ["rose"] }), "locked", "swatch");
  assert.equal(check([...base, at("settee", "floor", 6, 2), on("vase", "settee", 0)]), "invalid_slot", "no spots");
  assert.equal(check([...base, at("tbl", "floor", 6, 2), on("vase", "tbl", 2)]), "invalid_slot", "spot range");
  assert.equal(check([...base, at("tbl", "floor", 6, 2), on("vase", "tbl", 0), on("vase2", "tbl", 0)]), "slot_taken", "spot taken");
  assert.equal(check([...base, on("vase", "tbl", 0)]), "invalid_slot", "parent stored");
  assert.equal(check([...base, shelf("vase", "mantel", 0)], { ready: ["living-armchair"] }), "locked", "mantel unrestored");
  assert.equal(check([...base, shelf("vase", "worktop", 0)]), "invalid_slot", "another room's shelf");
  assert.equal(check([...base, window("curt")], { windowReady: false }), "locked", "window unrestored");
  assert.equal(check([...base, at("art", "wall", 3, 1)]), "slot_taken", "behind the tall shelf");
  assert.equal(check([...base, at("art", "wall", 5, 0)]), "invalid_slot", "the chimney breast");
  // A good arrangement.
  assert.equal(
    check([...base, at("settee", "floor", 7, 1, { materials: { primary: "rose", secondary: "walnut" } }), at("tbl", "floor", 7, 2), on("vase", "tbl", 1), at("art", "wall", 2, 0), window("curt"), shelf("vase2", "mantel", 2)]),
    null,
  );
});

test("rugs lie under furniture; only rugs meet rugs", () => {
  const pieces = { ...LIVING, rug: "rug-braided", rug2: "rug-runner" };
  const ctx = context("living", pieces);
  assert.equal(grid.checkArrangement([...base, at("rug", "rug", 4, 1), at("tbl", "floor", 5, 2)], ctx), null);
  assert.equal(grid.checkArrangement([...base, at("rug", "rug", 4, 1), at("rug2", "rug", 5, 2)], ctx), "slot_taken");
  assert.equal(grid.checkArrangement([...base, at("rug", "rug", 4, 0)], ctx), "invalid_slot", "rugs not on the hearth");
});

test("a kitchen wall waits for its step", () => {
  const pieces = { rack: "plate-rack" };
  assert.equal(grid.checkArrangement([at("rack", "wall", 10, 0)], context("kitchen", pieces, { ready: ["kitchen-table"] })), "invalid_slot");
  assert.equal(grid.checkArrangement([at("rack", "wall", 10, 0)], context("kitchen", pieces)), null);
});

// ------------------------------------------------------------ the editor's draft

test("moving a piece carries what stands on it; putting it away stores them too", () => {
  const ctx = context("living", LIVING);
  let items = [...base, at("tbl", "floor", 6, 2), on("vase", "tbl", 0)];
  items = grid.moveTo(items, items[2], { kind: "cell", layer: "floor", col: 8, row: 2 });
  assert.equal(grid.checkArrangement(items, ctx), null);
  assert.equal(items.find((p) => p.id === "vase").parent, "tbl");
  items = grid.putAway(items, "tbl");
  assert.deepEqual(items.map((p) => p.id).sort(), ["bk", "chair"]);
});

test("every target a piece is offered either fits or is marked as not fitting", () => {
  const ctx = context("living", LIVING);
  const piece = at("settee", "floor", null, null);
  const options = grid.targetsFor(piece, types["settee-linen"], base, ctx);
  assert.ok(options.length > 0);
  for (const o of options) {
    const placed = grid.moveTo(base, piece, o.target);
    assert.equal(grid.checkArrangement(placed, ctx) === null, o.ok, JSON.stringify(o.target));
  }
  assert.ok(grid.firstFit(base, piece, types["settee-linen"], ctx));
});

test("nudging moves to the nearest place that fits, in that direction", () => {
  const ctx = context("living", LIVING);
  const items = [...base, at("settee", "floor", 7, 1)];
  const right = grid.nudge(items, "settee", "right", ctx);
  assert.deepEqual(right, { kind: "cell", layer: "floor", col: 8, row: 1 });
  const back = grid.nudge(items, "settee", "up", ctx);
  assert.deepEqual(back, { kind: "cell", layer: "floor", col: 7, row: 0 });
  // Against the left wall's armchair and bookshelf it finds the next free place, or none.
  const left = grid.nudge(items, "settee", "left", ctx);
  assert.ok(left && left.kind === "cell" && left.col < 7);
});

test("replacing swaps a piece for a stored one in its place", () => {
  const ctx = context("living", { ...LIVING, cane: "armchair-cane" });
  const out = grid.replace(base, "chair", at("cane", "floor", null, null, { materials: { primary: "walnut" } }), ctx);
  assert.ok(out);
  const cane = out.find((p) => p.id === "cane");
  assert.equal(cane.col, 1);
  assert.equal(cane.row, 2);
  assert.ok(!out.some((p) => p.id === "chair"));
});

test("changes count what moved, came in or went away", () => {
  const moved = grid.moveTo(base, base[1], { kind: "cell", layer: "floor", col: 2, row: 2 });
  assert.equal(grid.changeCount(base, base), 0);
  assert.equal(grid.changeCount(base, moved), 1);
  assert.equal(grid.changeCount(base, [...moved, at("settee", "floor", 7, 1)]), 2);
  assert.equal(grid.changeCount(base, [base[0]]), 1);
});

test("your changes replay on a partner's newer arrangement", () => {
  const ctx = context("living", LIVING);
  // You brought in the settee; your partner meanwhile moved the armchair and saved.
  const mine = [...base, at("settee", "floor", 7, 1)];
  const theirs = [base[0], at("chair", "floor", 9, 2)];
  const { items, dropped } = grid.rebase(base, mine, theirs, ctx);
  assert.equal(dropped, 0);
  assert.equal(items.find((p) => p.id === "chair").col, 9, "theirs kept");
  assert.ok(items.some((p) => p.id === "settee"), "yours kept");
  // Where yours no longer fits, it's left out and counted.
  const crowded = [base[0], at("chair", "floor", 7, 1)];
  const second = grid.rebase(base, mine, crowded, ctx);
  assert.equal(second.dropped, 1);
  assert.equal(grid.checkArrangement(second.items, ctx), null);
});

// ------------------------------------------------------------ words

test("every piece, swatch, category and preset is named in English and French", () => {
  for (const id of constants.FURNISHING_IDS) {
    for (const d of [en, fr]) {
      assert.ok(d.furnishings[id]?.name && d.furnishings[id].a && d.furnishings[id].description, id);
    }
  }
  for (const id of constants.SWATCH_IDS) assert.ok(en.swatches[id] && fr.swatches[id], id);
  for (const id of constants.FURNISHING_CATEGORIES) assert.ok(en.furnishingCategories[id] && fr.furnishingCategories[id], id);
  for (const id of PRESET_IDS) assert.ok(en.house.editor.presets[id] && fr.house.editor.presets[id], id);
  for (const shelfId of Object.values(grids).flatMap((g) => Object.keys(g.shelves))) {
    assert.ok(en.house.editor.shelves[shelfId] && fr.house.editor.shelves[shelfId], shelfId);
  }
});
