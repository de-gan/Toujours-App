import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signedOut, worldCredentials } from "./credentials";

/**
 * The cottage, on the world test couple's own space (never a real couple's).
 * Restoration is permanent and paid, so these tests restore only what is
 * cheap and still to do, and skip a step once the house is past it: the
 * free front door, the living-room lamp, and one contested purchase. The SQL
 * suite (supabase/tests/world/06_house.sql) covers every rule in a
 * rolled-back transaction.
 */

test.describe.configure({ mode: "serial" });

type Account = { email: string; password: string };

async function signIn(browser: Browser, account: Account, options = {}): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  return page;
}

function client() {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
}

test("into the cottage: the door, the lamp, live for the partner, kept on reload", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(180_000);

  // From the garden, through the cottage's door.
  const a = await signIn(browser, worldCredentials!.a);
  await a.goto("/en/world");
  const meadow = a.getByRole("region", { name: "The Meadow: your garden" });
  await expect(meadow).toBeVisible({ timeout: 30_000 });
  await meadow.getByRole("button", { name: "Your cottage" }).click();
  await a.getByRole("dialog").last().getByRole("link", { name: "Go inside" }).click();
  await expect(a).toHaveURL(/\/en\/world\/house\/living$/);
  const room = a.getByRole("region", { name: "Living room, inside the cottage" });
  await expect(room).toBeVisible({ timeout: 30_000 });

  // The restoration book lists the room and the outside.
  await a.getByRole("button", { name: /^Restoration: \d+ of \d+ steps done here$/ }).click();
  const book = a.getByRole("dialog").last();
  await expect(book.getByRole("tab", { name: /Living room/ })).toBeVisible();
  await expect(book.getByRole("tab", { name: /Outside/ })).toBeVisible();
  await a.keyboard.press("Escape");

  // The front door costs nothing: restore it if it is still to do.
  await room.locator('[data-spot="door"]').click();
  const door = a.getByRole("dialog").last();
  await expect(door).toContainText("The front door");
  const ease = door.getByRole("button", { name: "Ease the front door: Restore" });
  if (await ease.isVisible()) {
    await ease.click();
    await expect(door).toContainText(/Done by You/);
  }
  await expect(door).toContainText("Fully restored.");
  await a.keyboard.press("Escape");

  // The lamp: hung if it can be afforded, then switched while the partner watches.
  await room.locator('[data-spot="lighting"]').click();
  let lamp = a.getByRole("dialog").last();
  const hang = lamp.getByRole("button", { name: /^Hang a lamp: Restore/ });
  if (await hang.isVisible()) {
    test.skip(await hang.isDisabled(), "not enough dewdrops left to hang the lamp");
    await hang.click();
    await expect(lamp.getByRole("button", { name: /Switch the lamp (on|off)/ })).toBeVisible();
  }
  lamp = a.getByRole("dialog").last();
  const toggle = lamp.getByRole("button", { name: /Switch the lamp (on|off)/ });
  await expect(toggle).toBeVisible();

  const b = await signIn(browser, worldCredentials!.b);
  await b.goto("/en/world/house/living");
  const roomB = b.getByRole("region", { name: "Living room, inside the cottage" });
  await expect(roomB).toBeVisible({ timeout: 30_000 });
  await roomB.locator('[data-spot="lighting"]').click();
  const lampB = b.getByRole("dialog").last();

  const wasOn = (await toggle.getAttribute("aria-pressed")) === "true";
  await toggle.click();
  const after = wasOn ? "The lamp is off." : "The lamp is on.";
  await expect(lamp).toContainText(after);
  // The partner sees it without reloading.
  await expect(lampB).toContainText(after, { timeout: 15_000 });

  // A reload keeps it.
  await a.reload();
  await expect(room).toBeVisible({ timeout: 30_000 });
  await room.locator('[data-spot="lighting"]').click();
  await expect(a.getByRole("dialog").last()).toContainText(after);

  await a.context().close();
  await b.context().close();
});

test("two partners buying the same step at once: one pays, once", async ({}, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  const a = client();
  const b = client();
  expect((await a.auth.signInWithPassword(worldCredentials!.a)).error).toBeNull();
  expect((await b.auth.signInWithPassword(worldCredentials!.b)).error).toBeNull();

  const state = (await a.rpc("world_state")).data as {
    world: { dewdrops: number };
    house: { available: string[] };
  };
  const { data: projects } = await a.from("world_house_projects").select("id, cost");
  const cost = new Map((projects ?? []).map((p) => [p.id as string, p.cost as number]));
  const target = state.house.available
    .filter((id) => (cost.get(id) ?? Infinity) <= state.world.dewdrops)
    .sort((x, y) => cost.get(x)! - cost.get(y)!)[0];
  test.skip(!target, "nothing left that the test couple can afford");

  const [ra, rb] = await Promise.all([a.rpc("house_restore", { p_project: target }), b.rpc("house_restore", { p_project: target })]);
  const outcomes = [ra, rb];
  expect(outcomes.filter((r) => !r.error)).toHaveLength(1);
  const refused = outcomes.find((r) => r.error)!;
  expect(refused.error!.message).toContain("already_done");

  const after = (await a.rpc("world_state")).data as { world: { dewdrops: number } };
  expect(after.world.dewdrops).toBe(state.world.dewdrops - cost.get(target)!);
});

test("the cottage in French on a phone", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "mobile", "phone layout");
  test.setTimeout(120_000);
  const page = await signIn(browser, worldCredentials!.a, { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  await page.goto("/fr/world/house/living");
  const room = page.getByRole("region", { name: "Salon, dans la chaumière" });
  await expect(room).toBeVisible({ timeout: 30_000 });
  // The room is wider than the phone and starts panned to its heart.
  const metrics = await room.evaluate((section) => {
    const el = section.firstElementChild as HTMLElement;
    return { left: el.scrollLeft, client: el.clientWidth, stage: (el.firstElementChild as HTMLElement).offsetWidth };
  });
  expect(metrics.stage).toBeGreaterThan(metrics.client);
  expect(metrics.left).toBeGreaterThan(0);
  // The rooms and the corners stay on screen.
  const nav = await page.getByRole("navigation", { name: "Pièces" }).boundingBox();
  expect(nav && nav.x + nav.width).toBeLessThanOrEqual(360);
  await room.locator('[data-spot="window"]').first().tap();
  await expect(page.getByRole("dialog").last()).toContainText("Fenêtre");
  await page.context().close();
});
