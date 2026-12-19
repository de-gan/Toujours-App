/**
 * The constellation's pure logic: the camera (screen ↔ sky units, zoom,
 * limits) and the arranging draft (operations replayed on the newest sky).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SKY, clampCamera, fitPoints, inSky, toScreen, toSky, zoomAt } from "../../src/features/world/sky/camera.ts";
import { applyOps, checkLink, countChanges, nextName, toPayload } from "../../src/features/world/sky/draft.ts";

const view = { width: 1200, height: 700 };

test("camera: screen and sky points round-trip", () => {
  const camera = { x: 1234, y: 567, scale: 0.21 };
  const point = { x: 300, y: 450 };
  const back = toScreen(camera, toSky(camera, point));
  assert.ok(Math.abs(back.x - point.x) < 1e-9 && Math.abs(back.y - point.y) < 1e-9);
});

test("camera: zooming keeps the point under the pointer still", () => {
  const camera = fitPoints([], view);
  const anchor = { x: 400, y: 300 };
  const before = toSky(camera, anchor);
  const after = toSky(zoomAt(camera, view, 2, anchor), anchor);
  assert.ok(Math.abs(before.x - after.x) < 1 && Math.abs(before.y - after.y) < 1);
});

test("camera: zoom and pan stay within limits", () => {
  const far = clampCamera({ x: -50_000, y: 90_000, scale: 100 }, view);
  assert.ok(far.scale <= (700 / SKY) * 12 + 1e-12);
  const visibleW = view.width / far.scale;
  assert.ok(far.x >= -visibleW * 0.25 - 1e-9 && far.x <= SKY);
  const tiny = clampCamera({ x: 0, y: 0, scale: 1e-6 }, view);
  assert.ok(tiny.scale >= (700 / SKY) * 0.9 - 1e-12);
});

test("camera: fitting shows every point", () => {
  const points = [{ x: 2000, y: 3000 }, { x: 7000, y: 6500 }];
  const camera = fitPoints(points, view);
  for (const p of points) {
    const s = toScreen(camera, p);
    assert.ok(s.x >= 0 && s.x <= view.width && s.y >= 0 && s.y <= view.height, JSON.stringify(s));
  }
});

test("camera: positions are rounded into the sky", () => {
  assert.deepEqual(inSky({ x: -3.2, y: 10_400.7 }), { x: 0, y: SKY });
  assert.deepEqual(inSky({ x: 12.6, y: 99.4 }), { x: 13, y: 99 });
});

const star = (id, x = null, y = null, constellation_id = null) => ({ id, x, y, constellation_id });
const base = () => ({
  stars: [star("a", 100, 100), star("b", 200, 200), star("c", 300, 300), star("d"), star("e", 500, 500, "k"), star("f", 600, 600, "k")],
  constellations: [{ id: "k", name: "Ours", description: "x", dated: null, hue: "rose" }],
  links: [{ constellation_id: "k", a: "e", b: "f" }],
});

test("draft: joining two loose stars starts a constellation", () => {
  const sky = applyOps(base(), [{ t: "link", a: "b", b: "a", id: "n1", name: "New" }]);
  assert.equal(sky.constellations.length, 2);
  assert.deepEqual(sky.links.at(-1), { constellation_id: "n1", a: "a", b: "b" });
  assert.equal(sky.stars.find((s) => s.id === "a").constellation_id, "n1");
});

test("draft: a loose star joins the constellation it is linked to", () => {
  const sky = applyOps(base(), [{ t: "link", a: "c", b: "e", id: "n1", name: "New" }]);
  assert.equal(sky.constellations.length, 1);
  assert.equal(sky.stars.find((s) => s.id === "c").constellation_id, "k");
});

test("draft: lines between two constellations, unplaced stars or twice are refused", () => {
  const two = applyOps(base(), [{ t: "link", a: "a", b: "b", id: "n1", name: "New" }]);
  assert.equal(checkLink(two, "a", "e"), "different");
  assert.equal(checkLink(two, "a", "d"), "unplaced");
  assert.equal(checkLink(two, "a", "b"), "linked");
  assert.equal(checkLink(two, "a", "a"), "self");
  assert.deepEqual(applyOps(two, [{ t: "link", a: "a", b: "e", id: "n2", name: "New" }]), two);
});

test("draft: a star left without lines leaves, an empty constellation goes", () => {
  const sky = applyOps(base(), [{ t: "unlink", a: "f", b: "e" }]);
  assert.equal(sky.constellations.length, 0);
  assert.ok(sky.stars.every((s) => s.constellation_id === null));
  // Still in the sky, where they were.
  assert.equal(sky.stars.find((s) => s.id === "e").x, 500);
});

test("draft: taking a star off the sky keeps it, without position or lines", () => {
  const sky = applyOps(base(), [{ t: "unplace", star: "e" }]);
  assert.deepEqual(sky.stars.find((s) => s.id === "e"), star("e"));
  assert.equal(sky.links.length, 0);
  assert.equal(sky.stars.length, 6);
});

test("draft: replayed on a newer sky, the partner's changes stay", () => {
  const ops = [{ t: "place", star: "d", x: 900, y: 900 }, { t: "link", a: "d", b: "a", id: "n1", name: "New" }];
  // Meanwhile: the partner moved c and renamed their constellation.
  const newer = base();
  newer.stars[2] = star("c", 333, 333);
  newer.constellations[0] = { ...newer.constellations[0], name: "Ours, renamed" };
  const sky = applyOps(newer, ops);
  assert.equal(sky.stars.find((s) => s.id === "c").x, 333);
  assert.equal(sky.constellations.find((c) => c.id === "k").name, "Ours, renamed");
  assert.equal(sky.stars.find((s) => s.id === "d").constellation_id, "n1");
  // And an operation that no longer fits is skipped: the partner took a off the sky.
  const without = base();
  without.stars[0] = star("a");
  const skipped = applyOps(without, ops);
  assert.equal(skipped.links.length, 1);
  assert.equal(skipped.stars.find((s) => s.id === "d").x, 900);
});

test("draft: changes are counted, and the payload has only placed stars", () => {
  const before = base();
  const after = applyOps(before, [{ t: "place", star: "d", x: 1, y: 2 }, { t: "link", a: "a", b: "b", id: "n1", name: "N" }]);
  assert.equal(countChanges(before, after), 2);
  assert.equal(countChanges(before, before), 0);
  const payload = toPayload(after, 7);
  assert.equal(payload.version, 7);
  assert.equal(payload.stars.length, 6);
  assert.ok(payload.constellations.every((c) => typeof c.hue === "string"));
  assert.equal(nextName(after, "N"), "N 2");
  assert.equal(nextName(after, "Fresh"), "Fresh");
});

test("camera: a fit on a portrait phone keeps stars clear of the controls at the edges", () => {
  const phone = { width: 390, height: 640 };
  const points = [{ x: 1821, y: 6789 }, { x: 4711, y: 3266 }, { x: 7684, y: 5936 }];
  const camera = fitPoints(points, phone);
  for (const p of points) {
    const s = toScreen(camera, p);
    assert.ok(s.x >= 64 && s.x <= phone.width - 64 && s.y >= 76 && s.y <= phone.height - 76, JSON.stringify(s));
  }
});
