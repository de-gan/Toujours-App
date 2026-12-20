import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signedOut, worldCredentials } from "./credentials";

/**
 * Furnishing the cottage, on the world test couple's own space (never a real
 * couple's). Purchases are permanent and paid, so each test checks what the
 * couple can do and afford, and skips what it can't. Every rule, room and
 * code is covered in a rolled-back transaction by
 * supabase/tests/world/07_furnishing.sql, and the pure placement rules by
 * tests/unit/world-furnishing.test.mjs.
 */

test.describe.configure({ mode: "serial" });

type Account = { email: string; password: string };
type HouseState = {
  world: { dewdrops: number };
  house: {
    rooms: { id: string; version: number }[];
    furnishings: { id: string; type: string; room: string | null }[];
    furnishings_open: string[];
  };
};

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

async function client(account: Account) {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
  expect((await c.auth.signInWithPassword(account)).error).toBeNull();
  return c;
}

test("the server refuses what the editor would never send", async ({}, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  const a = await client(worldCredentials!.a);
  const state = (await a.rpc("world_state")).data as HouseState;
  const living = state.house.rooms.find((r) => r.id === "living");
  const version = living?.version ?? 0;

  // An unknown type, an unknown room, a stale version: refused, nothing spent.
  expect((await a.rpc("house_buy", { p_type: "no-such-thing" })).error?.message).toContain("not_found");
  expect((await a.rpc("house_arrange", { p_room: "attic", p_version: 0, p_items: [] })).error?.message).toContain("not_found");
  const stale = await a.rpc("house_arrange", { p_room: "living", p_version: version + 5, p_items: [] });
  expect(stale.error?.message).toMatch(/world:(conflict|locked)/);
  // A piece that isn't theirs (a made-up id) can't be placed.
  const forged = await a.rpc("house_arrange", {
    p_room: "living",
    p_version: version,
    p_items: [{ id: "00000000-0000-4000-8000-000000000000", layer: "floor", col: 0, row: 0, flipped: false, materials: {} }],
  });
  expect(forged.error).not.toBeNull();

  const after = (await a.rpc("world_state")).data as HouseState;
  expect(after.world.dewdrops).toBe(state.world.dewdrops);
});

test("two partners buying the last thing they can afford: one pays, the balance never goes below zero", async ({}, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  const a = await client(worldCredentials!.a);
  const b = await client(worldCredentials!.b);
  const state = (await a.rpc("world_state")).data as HouseState;
  const { data: types } = await a.from("world_furnishing_types").select("id, cost");
  const dew = state.world.dewdrops;
  // Something either could buy alone, but not both.
  const target = (types ?? [])
    .filter((t) => state.house.furnishings_open.includes(t.id as string) && (t.cost as number) <= dew && 2 * (t.cost as number) > dew)
    .sort((x, y) => (x.cost as number) - (y.cost as number))[0];
  test.skip(!target, "no open piece the test couple can afford exactly once");

  const [ra, rb] = await Promise.all([a.rpc("house_buy", { p_type: target.id }), b.rpc("house_buy", { p_type: target.id })]);
  const outcomes = [ra, rb];
  expect(outcomes.filter((r) => !r.error)).toHaveLength(1);
  expect(outcomes.find((r) => r.error)!.error!.message).toContain("insufficient_funds");

  const after = (await a.rpc("world_state")).data as HouseState;
  expect(after.world.dewdrops).toBe(dew - (target.cost as number));
  expect(after.house.furnishings.filter((f) => f.type === target.id).length).toBe(
    state.house.furnishings.filter((f) => f.type === target.id).length + 1,
  );
});

test("arranging the living room: preview, save, live for the partner, kept on reload, stale save refused", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(180_000);

  const a = await signIn(browser, worldCredentials!.a);
  await a.goto("/en/world/house/living");
  const room = a.getByRole("region", { name: "Living room, inside the cottage" });
  await expect(room).toBeVisible({ timeout: 30_000 });
  await a.getByRole("button", { name: /^Decorate/ }).click();
  const panel = a.getByRole("dialog").last();

  // Before the armchair is reupholstered, Decorate offers finishes and says what opens arranging.
  if (await panel.getByText(/Arranging furniture here opens with/).isVisible()) {
    await expect(panel).toContainText("Reupholster the armchair");
    test.skip(true, "the test couple hasn't opened arranging in the living room yet");
  }

  // The editor: the room stays visible, with tabs for what's in it, stored, shop, layouts, finishes.
  await expect(panel).toContainText("Arranging the living room");
  await expect(panel.getByRole("tab", { name: "In the room" })).toBeVisible();
  await expect(room).toBeVisible();

  // Pick the first piece in the room and nudge it somewhere it fits.
  await panel.getByRole("tabpanel").getByRole("button").first().click();
  let moved = false;
  for (const dir of ["right", "left", "forward", "back"]) {
    const nudge = panel.getByRole("button", { name: new RegExp(`^Move .*${dir}`, "i") });
    if ((await nudge.count()) && (await nudge.first().isEnabled())) {
      await nudge.first().click();
      moved = true;
      break;
    }
  }
  test.skip(!moved, "the chosen piece has nowhere else to go");
  // Nothing is saved yet: the partner opens the same room meanwhile.
  const b = await signIn(browser, worldCredentials!.b);
  await b.goto("/en/world/house/living");
  await expect(b.getByRole("region", { name: "Living room, inside the cottage" })).toBeVisible({ timeout: 30_000 });

  const save = panel.getByRole("button", { name: /^Save the living room/ });
  await expect(save).toBeEnabled();
  const before = ((await (await client(worldCredentials!.a)).rpc("world_state")).data as HouseState).house.rooms.find((r) => r.id === "living")!.version;
  await save.click();
  await expect(a.getByText("The living room is arranged.")).toBeVisible({ timeout: 15_000 });

  // The partner sees the new version without reloading; a save against the old one is refused.
  const bc = await client(worldCredentials!.b);
  await expect
    .poll(async () => ((await bc.rpc("world_state")).data as HouseState).house.rooms.find((r) => r.id === "living")!.version, { timeout: 15_000 })
    .toBe(before + 1);
  const late = await bc.rpc("house_arrange", { p_room: "living", p_version: before, p_items: [] });
  expect(late.error?.message).toContain("conflict");
  await expect(b.getByRole("region", { name: "Living room, inside the cottage" })).toBeVisible();

  // A reload keeps it.
  await a.reload();
  await expect(room).toBeVisible({ timeout: 30_000 });
  const reloaded = ((await bc.rpc("world_state")).data as HouseState).house.rooms.find((r) => r.id === "living")!.version;
  expect(reloaded).toBe(before + 1);

  await a.context().close();
  await b.context().close();
});

test("decorating on a phone, in French", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "mobile", "phone layout");
  test.setTimeout(120_000);
  const page = await signIn(browser, worldCredentials!.a, { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  await page.goto("/fr/world/house/living");
  const room = page.getByRole("region", { name: "Salon, dans la chaumière" });
  await expect(room).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /^Décorer/ }).tap();
  const panel = page.getByRole("dialog").last();
  await expect(panel).toBeVisible();
  // A bottom sheet, inside the phone's width, with the room still on screen above it.
  const box = await panel.boundingBox();
  expect(box && box.x).toBeGreaterThanOrEqual(0);
  expect(box && box.x + box.width).toBeLessThanOrEqual(360);
  expect(box && box.y).toBeGreaterThan(200);
  await expect(panel).toContainText(/Décorer le salon|Aménager le salon/);
  await page.context().close();
});
