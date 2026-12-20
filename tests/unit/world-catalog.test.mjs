/**
 * Our Little World: the app's catalog ids and dictionaries agree with the
 * database's catalog. Runs with Node's own test runner (no dependencies);
 * Node strips the TypeScript types of the files it imports.
 *
 *   npm run test:unit
 *
 * The catalog ids are read from the migration's seed statements, so a new
 * plant, decoration, achievement or challenge added there without the app
 * (or the other way round) fails here.
 */
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as catalog from "../../src/features/world/constants.ts";
import en from "../../src/features/world/i18n/en.ts";
import fr from "../../src/features/world/i18n/fr.ts";

const migrations = readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(`supabase/migrations/${name}`, "utf8"))
  .join("\n");

/** The first column of every row inserted into `table` across the migrations. */
function seededIds(table) {
  const ids = [];
  const pattern = new RegExp(`insert into public\\.${table} \\([^)]*\\) values([\\s\\S]*?);\\n`, "g");
  for (const [, rows] of migrations.matchAll(pattern)) {
    for (const [, id] of rows.matchAll(/^\s*\('([a-z][a-z0-9-]*)'/gm)) ids.push(id);
  }
  return ids;
}

const tables = {
  world_locations: catalog.LOCATION_IDS,
  world_plots: catalog.PLOT_IDS,
  world_decor_slots: catalog.SLOT_IDS,
  world_species: catalog.SPECIES_IDS,
  world_decor_types: catalog.DECOR_IDS,
  world_achievements: catalog.ACHIEVEMENT_IDS,
  world_challenge_templates: catalog.CHALLENGE_IDS,
  world_discoveries: catalog.DISCOVERY_IDS,
  world_celestials: catalog.CELESTIAL_IDS,
  world_minigames: catalog.MINIGAME_IDS,
  world_cosmetics: catalog.COSMETIC_IDS,
  world_rooms: catalog.ROOM_IDS,
  world_house_projects: catalog.PROJECT_IDS,
};

for (const [table, ids] of Object.entries(tables)) {
  test(`${table}: the app knows exactly the seeded ids`, () => {
    assert.deepEqual([...seededIds(table)].sort(), [...ids].sort());
  });
}

test("the spec's mandatory flowers are in the catalog", () => {
  for (const id of ["rose-white", "rose-blue", "lotus-white", "lotus-pink", "tulip-red", "tulip-pink", "tulip-yellow", "tulip-white", "tulip-purple"]) {
    assert.ok(catalog.SPECIES_IDS.includes(id), id);
  }
  assert.ok(catalog.SPECIES_IDS.length >= 12 && catalog.SPECIES_IDS.length <= 15);
});

const named = {
  locations: catalog.LOCATION_IDS,
  plots: catalog.PLOT_IDS,
  slots: catalog.SLOT_IDS,
  species: catalog.SPECIES_IDS,
  decorations: catalog.DECOR_IDS,
  achievements: catalog.ACHIEVEMENT_IDS,
  challenges: catalog.CHALLENGE_IDS,
  discoveries: catalog.DISCOVERY_IDS,
  celestials: catalog.CELESTIAL_IDS,
  minigames: catalog.MINIGAME_IDS,
  cosmetics: catalog.COSMETIC_IDS,
  rooms: catalog.ROOM_IDS,
  projects: catalog.PROJECT_IDS,
  achievementCategories: catalog.ACHIEVEMENT_CATEGORIES,
  ledgerReasons: catalog.LEDGER_REASONS,
  weather: catalog.WEATHER,
  starCategories: catalog.STAR_CATEGORIES,
  hues: catalog.CONSTELLATION_HUES,
  activities: catalog.DAILY_ACTIVITIES,
  phases: catalog.PHASES,
  stages: catalog.STAGES,
  starStyles: catalog.STAR_STYLES,
  events: catalog.EVENT_KINDS,
};

for (const [dictionary, name] of [[en, "en"], [fr, "fr"]]) {
  for (const [section, ids] of Object.entries(named)) {
    test(`${name}: ${section} names every id, and nothing else`, () => {
      assert.deepEqual(Object.keys(dictionary[section]).sort(), [...ids].sort());
    });
  }
  test(`${name}: every room names each of its spots, slots and original finishes`, () => {
    for (const room of catalog.ROOM_IDS) {
      assert.deepEqual(Object.keys(dictionary.rooms[room].spots).sort(), [...catalog.HOUSE_CATEGORIES].sort(), room);
      assert.deepEqual(Object.keys(dictionary.rooms[room].slots).sort(), [...catalog.FINISH_SLOTS].sort(), room);
      assert.deepEqual(Object.keys(dictionary.rooms[room].originals).sort(), [...catalog.FINISH_SLOTS].sort(), room);
    }
  });
  test(`${name}: every renovation category has a name`, () => {
    assert.deepEqual(Object.keys(dictionary.house.categories).sort(), [...catalog.HOUSE_CATEGORIES].sort());
  });
  test(`${name}: every refusal has a message`, () => {
    for (const code of [...catalog.WORLD_ERRORS, "notSignedIn", "failed"]) assert.ok(dictionary.errors[code], code);
  });
}

/** Every string in a dictionary, by its path. */
function strings(value, path = []) {
  if (typeof value === "string") return [[path.join("."), value]];
  return Object.entries(value).flatMap(([key, inner]) => strings(inner, [...path, key]));
}

test("French and English use the same placeholders", () => {
  const french = new Map(strings(fr));
  for (const [path, english] of strings(en)) {
    const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(placeholders(french.get(path) ?? ""), placeholders(english), path);
  }
});

test("French typography: no plain space before ; : ! ?, and typographic apostrophes", () => {
  for (const [path, text] of strings(fr)) {
    assert.doesNotMatch(text, / [;:!?]/, path);
    assert.doesNotMatch(text, /'/, path);
  }
});

test("English uses typographic apostrophes", () => {
  for (const [path, text] of strings(en)) assert.doesNotMatch(text, /'/, path);
});
