/**
 * Life in the house: what the migration (20261230120000_world_house_life)
 * seeds agrees with the app's ids, keys and words, and the page reads the
 * stored state (src/features/world/house/life.ts) the way house_use and
 * house_set wrote it (supabase/tests/world/08_house_life.sql).
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as constants from "../../src/features/world/constants.ts";
import * as life from "../../src/features/world/house/life.ts";
import { KEEPSAKE_SPOTS } from "../../src/features/world/scene/house.ts";
import en from "../../src/features/world/i18n/en.ts";
import fr from "../../src/features/world/i18n/fr.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261230120000_world_house_life.sql", import.meta.url), "utf8");

const actions = [...sql.matchAll(/set actions = '(\{.*?\})'/gs)].map((m) => JSON.parse(m[1]));
const roomActions = JSON.parse(sql.match(/update public\.world_rooms set actions =\s*'(\{.*?\})';/s)[1]);
const vessels = Object.fromEntries([...sql.matchAll(/set vessel = '(\{[^']*\})' where id = '([a-z-]+)'/g)].map((m) => [m[2], JSON.parse(m[1])]));
const bouquets = Object.fromEntries(
  [...sql.matchAll(/\('([a-z-]+)',\s*'(common|uncommon|rare|legendary)',\s*'(\{[^']*\})', '(\{[^']*\})', (true|false), (\d+)\)/g)].map((m) => [
    m[1],
    { rarity: m[2], rule: JSON.parse(m[3]), secret: m[5] === "true" },
  ]),
);
const keepsakes = Object.fromEntries(
  [...sql.matchAll(/\('([a-z-]+)',\s*(null|'(\w+)'),\s*'(\{[^']*\})', (\d+), '(\{[^']*\})', (\d+)\)/g)].map((m) => [
    m[1],
    { room: m[3] ?? null, requirement: JSON.parse(m[4]), min_species: Number(m[5]) },
  ]),
);

test("the migration's seeds were read", () => {
  assert.equal(actions.length, 4);
  assert.deepEqual(Object.keys(roomActions).sort(), ["mood", "window"]);
  assert.equal(Object.keys(vessels).length, 5);
  assert.equal(Object.keys(bouquets).length, 9);
  assert.equal(Object.keys(keepsakes).length, 4);
});

test("every action key and option is known to the app and named in both languages", () => {
  const specs = [...actions.flatMap((a) => Object.entries(a)), ...Object.entries(roomActions)];
  for (const [key, spec] of specs) {
    assert.ok(constants.ACTION_KEYS.includes(key), key);
    assert.ok(constants.ACTION_KINDS.includes(spec.kind), `${key}: ${spec.kind}`);
    for (const o of spec.options ?? []) assert.ok(constants.ACTION_OPTIONS.includes(o), `${key}: ${o}`);
    if (spec.event) assert.ok(constants.EVENT_KINDS.includes(spec.event), spec.event);
  }
  for (const dict of [en, fr]) {
    for (const key of constants.ACTION_KEYS) assert.ok(dict.house.actions[key]?.label, key);
    for (const key of ["on", "lit", "tea", "places", "window"]) {
      const t = dict.house.actions[key];
      assert.ok(t.on && t.off && t.isOn && t.isOff, key);
    }
    for (const o of constants.ACTION_OPTIONS) assert.ok(dict.house.options[o], o);
    for (const m of constants.MOODS) assert.ok(dict.house.life.moods[m], m);
    for (const id of constants.TRACK_IDS) assert.ok(dict.house.tracks[id].name && dict.house.tracks[id].description, id);
    for (const id of constants.BOOK_IDS) assert.ok(dict.house.books.volumes[id].name && dict.house.books.volumes[id].hint, id);
  }
});

test("vessels hold real kinds of flower; roses, tulips and lotuses can all come indoors", () => {
  const kinds = new Set(Object.values(vessels).flatMap((v) => v.kinds));
  for (const k of ["rose", "tulip", "lotus"]) assert.ok(kinds.has(k), k);
  for (const [id, v] of Object.entries(vessels)) {
    assert.ok(constants.FURNISHING_IDS.includes(id), id);
    assert.ok(v.stems >= 1 && v.stems <= 12, `${id}: stems`);
    for (const dict of [en, fr]) for (const k of v.kinds) assert.ok(dict.house.flowers.kinds[k], `${id}: ${k}`);
  }
});

test("bouquets and keepsakes match the app, the scene and both dictionaries", () => {
  assert.deepEqual(Object.keys(bouquets).sort(), [...constants.BOUQUET_IDS].sort());
  assert.deepEqual(Object.keys(keepsakes).sort(), [...constants.KEEPSAKE_IDS].sort());
  for (const [id, b] of Object.entries(bouquets)) {
    for (const s of [...(b.rule.species ?? []), ...(b.rule.only ?? [])]) assert.ok(constants.SPECIES_IDS.includes(s), `${id}: ${s}`);
    for (const v of b.rule.vessels ?? []) assert.ok(v in vessels, `${id}: ${v}`);
    for (const dict of [en, fr]) assert.ok(dict.bouquets[id].name && dict.bouquets[id].description && dict.bouquets[id].hint, id);
  }
  for (const [id, k] of Object.entries(keepsakes)) {
    if (k.room) assert.equal(KEEPSAKE_SPOTS[id]?.room, k.room, `${id}: spot`);
    else assert.equal(KEEPSAKE_SPOTS[id], undefined, id);
    for (const dict of [en, fr]) assert.ok(dict.keepsakes[id].name && dict.keepsakes[id].hint, id);
  }
  // The blue and white roses each have a bouquet of their own.
  const named = Object.values(bouquets).flatMap((b) => [...(b.rule.species ?? []), ...(b.rule.only ?? [])]);
  for (const s of ["rose-blue", "rose-white", "lotus-white", "lotus-pink"]) assert.ok(named.includes(s), s);
});

// ------------------------------------------------------------------- life.ts

const lamp = { glow: true, actions: { on: { kind: "toggle" } }, features: [] };
const candles = { glow: true, actions: { lit: { kind: "toggle" } }, features: [] };
const teapot = { glow: false, actions: { tea: { kind: "timed", hours: 2 } }, features: [] };
const board = { glow: false, actions: {}, features: ["notes"] };
const now = Date.parse("2026-12-20T12:00:00Z");

test("a lamp follows the room until it is switched itself; candles only when lit", () => {
  assert.equal(life.lightOn(lamp, {}, true), true);
  assert.equal(life.lightOn(lamp, { on: false }, true), false);
  assert.equal(life.lightOn(lamp, { on: true }, false), true);
  assert.equal(life.lightOn(candles, {}, true), false);
  assert.equal(life.lightOn(candles, { lit: true }, false), true);
});

test("tea is warm until its time; a timed press turns it the other way", () => {
  const later = "2026-12-20T13:00:00Z";
  assert.equal(life.timedUntil(later, now), later);
  assert.equal(life.timedUntil("2026-12-20T11:00:00Z", now), null);
  assert.equal(life.timedUntil(true, now), null);
  assert.equal(life.pieceLife({ id: "p", state: { tea: later }, flowers: [] }, teapot, { roomLamp: false, now, playing: null, note: null }).tea, true);
  assert.equal(life.nextValue({ kind: "timed" }, later, now), false);
  assert.equal(life.nextValue({ kind: "timed" }, "2026-12-20T11:00:00Z", now), true);
  assert.equal(life.nextValue({ kind: "toggle" }, true, now), false);
  assert.equal(life.nextValue({ kind: "toggle" }, undefined, now), true);
});

test("places at a table read the same on both screens, and ignore anything odd", () => {
  const state = { places: { "b-user": "supper", "a-user": "tea", "c-user": "cake" } };
  assert.deepEqual(life.placesOf(state), [
    { by: "a-user", option: "tea" },
    { by: "b-user", option: "supper" },
  ]);
  assert.deepEqual(life.placesOf({}), []);
});

test("a piece plays only on the screen that started it; the board shows the latest note", () => {
  const ctx = { roomLamp: false, now, playing: "p", note: "Hello" };
  assert.equal(life.pieceLife({ id: "p", state: {}, flowers: [] }, board, ctx).playing, true);
  assert.equal(life.pieceLife({ id: "q", state: {}, flowers: [] }, board, ctx).playing, false);
  assert.equal(life.pieceLife({ id: "p", state: {}, flowers: [] }, board, ctx).note, "Hello");
  assert.equal(life.pieceLife({ id: "p", state: {}, flowers: [] }, lamp, ctx).note, null);
});

test("a room's window and light, as house_set left them", () => {
  const state = (s) => ({ house: { rooms: [{ id: "living", state: s }] } });
  assert.deepEqual(life.roomLife(state({}), "living"), { windowOpen: false, mood: "warm" });
  assert.deepEqual(life.roomLife(state({ window: true, mood: "cozy" }), "living"), { windowOpen: true, mood: "cozy" });
  assert.deepEqual(life.roomLife(state({ mood: "neon" }), "living"), { windowOpen: false, mood: "warm" });
  assert.deepEqual(life.roomLife(state({}), "kitchen"), { windowOpen: false, mood: "warm" });
});

test("only flowers grown to bloom, of a vessel's kinds, can go in it", () => {
  const species = [
    { id: "rose-blue", category: "rose" },
    { id: "lotus-pink", category: "lotus" },
    { id: "tulip-red", category: "tulip" },
  ];
  const grown = life.grownSpecies({ collection: [{ kind: "species", item_id: "rose-blue" }, { kind: "decor", item_id: "bench" }] });
  assert.deepEqual([...grown], ["rose-blue"]);
  assert.deepEqual(life.vesselChoices({ stems: 2, kinds: ["rose", "tulip"] }, { species }, grown), [
    { species: "rose-blue", grown: true },
    { species: "tulip-red", grown: false },
  ]);
});

test("a note shows in your language only if it was translated into it", () => {
  const n = { body: "Bonjour", locale: "fr", translation: { locale: "en", body: "Hello" } };
  assert.equal(life.noteText(n, "en", false), "Hello");
  assert.equal(life.noteText(n, "en", true), "Bonjour");
  assert.equal(life.noteText(n, "fr", false), "Bonjour");
  assert.equal(life.noteText({ body: "Hi", locale: null, translation: null }, "fr", false), "Hi");
});

test("keepsakes show once their corner is restored; the mouse only after dark; never twice", () => {
  const k = { id: "mouse-hole", requirement: { projects: ["kitchen-range-1"] }, min_species: 0 };
  const state = (ready, found = false) => ({
    house: { progress: ready ? [{ project: "kitchen-range-1", ready: true }] : [] },
    collection: found ? [{ kind: "keepsake", item_id: "mouse-hole" }] : [],
  });
  assert.equal(life.keepsakeShown(k, state(false), "night"), false);
  assert.equal(life.keepsakeShown(k, state(true), "day"), false);
  assert.equal(life.keepsakeShown(k, state(true), "evening"), true);
  assert.equal(life.keepsakeShown(k, state(true, true), "night"), false);
  const pressed = { id: "pressed-flower", requirement: {}, min_species: 2 };
  const grown = (n) => ({ house: { progress: [] }, collection: Array.from({ length: n }, (_, i) => ({ kind: "species", item_id: `s${i}` })) });
  assert.equal(life.keepsakeShown(pressed, grown(1), "day"), false);
  assert.equal(life.keepsakeShown(pressed, grown(2), "day"), true);
});

test("each bouquet has a picture: its own flowers, in a vessel it may go in", () => {
  const species = constants.SPECIES_IDS.map((id) => ({ id, category: id.split("-")[0] === "cherry" ? "tree" : id.split("-")[0] }));
  for (const [id, b] of Object.entries(bouquets)) {
    const sample = life.bouquetSample(b.rule, species);
    assert.ok(sample.stems.length >= 1, id);
    assert.ok(sample.vessel in vessels, `${id}: ${sample.vessel}`);
    if (b.rule.vessels) assert.ok(b.rule.vessels.includes(sample.vessel), id);
    for (const s of b.rule.species ?? []) assert.ok(sample.stems.includes(s), `${id}: ${s}`);
  }
});

test("each keepsake's tap area is as large as the room's other tap areas, inside the room", () => {
  for (const [id, at] of Object.entries(KEEPSAKE_SPOTS)) {
    assert.ok(Math.min(at.w, at.h) >= 74, `${id}: ${at.w}x${at.h}`);
    assert.ok(at.x - at.w / 2 >= 0 && at.x + at.w / 2 <= 1600 && at.y - at.h / 2 >= 0 && at.y + at.h / 2 <= 900, id);
  }
});
