/**
 * The iPhone's widgets are written in Swift: their moods, countdown icons and
 * colours are copies of the site's. These fail when one changes without the other.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const assets = "ios/App/ToujoursWidgets/Assets.xcassets";
const has = (name) => existsSync(new URL(`../../${assets}/${name}.imageset/${name}.svg`, import.meta.url));
const keys = (source, list) => [...source.match(new RegExp(`${list}[^=]*= \\[([^\\]]*)\\]`))[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

test("the widgets name every mood as the site does", () => {
  const swift = Object.fromEntries([...read("ios/App/ToujoursWidgets/Words.swift").matchAll(/"([a-z]+)": \("([^"]+)", "([^"]+)"\)/g)].map(([, id, en, fr]) => [id, { en, fr }]));
  for (const [i, locale] of ["en", "fr"].entries()) {
    const block = read(`src/i18n/dictionaries/${locale}.ts`).match(/\bmoods: \{\s*labels: \{([^}]*)\}/)[1];
    const site = Object.fromEntries([...block.matchAll(/([a-z]+): "([^"]+)"/g)].map(([, id, label]) => [id, label]));
    assert.ok(Object.keys(site).length >= 11, `${i}: moods found`);
    assert.deepEqual(Object.fromEntries(Object.entries(swift).map(([id, label]) => [id, label[locale]])), site);
  }
  for (const id of Object.keys(swift)) assert.ok(has(`mood-${id}`) && has(`mood-${id}-large`), id);
});

test("the widgets have every countdown icon", () => {
  const icons = keys(read("src/features/countdowns/constants.ts"), "COUNTDOWN_ICONS");
  assert.ok(icons.length >= 12);
  for (const icon of icons) assert.ok(has(`date-${icon}`), icon);
});

test("the widgets' colours are the site's", () => {
  const css = read("src/styles/globals.css");
  for (const [asset, token] of [["Paper", "paper"], ["Ink", "ink"], ["InkSoft", "ink-soft"], ["InkFaint", "ink-faint"], ["Line", "line"], ["Brand", "brand"], ["Sage", "sage-text"], ["Clay", "clay-text"], ["Rosewood", "rosewood-text"]]) {
    const used = new Set([...css.matchAll(new RegExp(`--tj-${token}: *(#[0-9a-f]{6});`, "g"))].map((m) => m[1]));
    for (const { color } of JSON.parse(read(`${assets}/${asset}.colorset/Contents.json`)).colors) {
      const { red, green, blue } = color.components;
      const hex = `#${[red, green, blue].map((part) => part.slice(2).toLowerCase()).join("")}`;
      assert.ok(used.has(hex), `${asset} ${hex} is not ${token} (${[...used].join(", ")})`);
    }
  }
});
