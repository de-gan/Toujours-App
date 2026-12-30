import { expect, test, type Page } from "./fixtures";
import { signedOut } from "./credentials";

/**
 * Our Tree. Watering is once a day and pays a Dewdrop, so the rules are
 * covered by the SQL suite (supabase/tests/tree/01_tree.sql), which rolls
 * back. Here, the page's own component on /design/tree (development only, in
 * memory, never sends anything), and that the old World's links lead here.
 */
async function review(page: Page, lang: "en" | "fr" = "en") {
  const response = await page.goto(`/${lang}/design/tree`);
  test.skip(response?.status() === 404, "the art review only exists in development");
  const scene = page.getByRole("region", { name: lang === "en" ? "Our Tree" : "Notre arbre" });
  await expect(scene.locator("canvas").first()).toBeAttached({ timeout: 30_000 });
  return scene;
}

const days = (page: Page) => page.getByLabel("Exact day");
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);

test.describe("on the tree's review page", () => {
  test.use({ storageState: signedOut });

  test("watering: one press, one Dewdrop, and the day is done", async ({ page }) => {
    const scene = await review(page);
    await days(page).fill("40");
    await expect(scene.getByText("40 Dewdrops")).toBeAttached();
    const button = scene.getByRole("button", { name: "Water the tree" });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await button.dblclick();
    await expect(scene.getByRole("status")).toHaveText("1 Dewdrop for you both");
    await expect(scene.getByText("You watered it today.")).toBeVisible();
    await expect(scene.getByText("It will grow a little overnight.")).toBeVisible();
    await expect(scene.getByText("41 Dewdrops")).toBeAttached();
    await expect(button).toHaveCount(0);
    await expect(scene.locator("[data-watered]")).toBeFocused();
  });

  test("your partner's watering shows as theirs, with nothing left to press", async ({ page }) => {
    const scene = await review(page);
    await page.getByLabel("Watered today").selectOption("partner");
    await expect(scene.getByText("Camille watered it today.")).toBeVisible();
    await expect(scene.getByRole("button", { name: "Water the tree" })).toHaveCount(0);
  });

  test("planting the sapling", async ({ page }) => {
    const scene = await review(page);
    await page.getByLabel("Planted").uncheck();
    await expect(scene.getByRole("img")).toHaveAttribute("aria-label", "A quiet patch of bare earth under a wide sky");
    await scene.getByRole("button", { name: "Plant our sapling" }).click();
    await expect(scene.getByRole("button", { name: "Water the tree" })).toBeVisible();
    await expect(scene.getByRole("button", { name: "The sapling" })).toBeVisible();
  });

  test("about the tree: opens, closes with Escape, gives the focus back", async ({ page }) => {
    const scene = await review(page);
    await days(page).fill("365");
    const about = scene.getByRole("button", { name: "The majestic tree" });
    await about.click();
    const panel = page.getByRole("dialog", { name: "The majestic tree" });
    await expect(panel).toContainText("5 January 2027");
    await expect(panel).toContainText("365 days");
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(about).toBeFocused();
  });

  test("in French, at 320 px, nothing spills and everything can be read", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const scene = await review(page, "fr");
    await page.getByLabel("Watered today").selectOption("partner");
    await expect(scene.getByText("Camille l’a arrosé aujourd’hui.")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.getByLabel("Watered today").selectOption("no");
    // Wholly inside the scene, which is as wide as the phone.
    const [button, frame] = [(await scene.getByRole("button", { name: "Arroser l’arbre" }).boundingBox())!, (await scene.boundingBox())!];
    expect(button.x).toBeGreaterThanOrEqual(frame.x);
    expect(button.x + button.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(button.y + button.height).toBeLessThanOrEqual(frame.y + frame.height);
  });

  test("reduced motion: watering works, and nothing moves", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const scene = await review(page);
    await days(page).fill("400");
    await page.getByLabel("Light").selectOption("night");
    await scene.getByRole("button", { name: "Water the tree" }).click();
    await expect(scene.getByText("You watered it today.")).toBeVisible();
    await expect.poll(() => running(page)).toBe(0);
  });
});

test.describe("the days to come (the demo page)", () => {
  test.use({ storageState: signedOut });

  test("slide through the days, buy, move, put away, and go back in time", async ({ page }) => {
    const response = await page.goto("/en/design/tree/demo");
    test.skip(response?.status() === 404, "the demo only exists in development");
    const dew = page.locator("[data-dew]");
    const row = page.locator("[data-item=pond]");
    await expect(page.locator("canvas").first()).toBeAttached({ timeout: 30_000 });
    await expect(row.getByRole("button", { name: "Buy Lily pond" })).toBeDisabled();
    await page.getByRole("button", { name: "1 month", exact: true }).click();
    await expect(dew).toHaveText("30");
    await row.getByRole("button", { name: "Buy Lily pond" }).click();
    await expect(dew).toHaveText("5");
    await row.getByRole("button", { name: "Move Lily pond" }).click();
    await row.getByRole("button", { name: "Put away Lily pond" }).click();
    await expect(row).toContainText("Yours, put away");
    await expect(dew).toHaveText("5");
    await page.getByLabel("Exact day").fill("20");
    await expect(dew).toHaveText("20");
    await expect(row).toContainText("Yours from day 30");
    await page.getByLabel("Day", { exact: true }).focus();
    await page.keyboard.press("End");
    await expect(page.getByLabel("Exact day")).toHaveValue("3650");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("who comes by: ask for company, dress them, and visit again", async ({ page }) => {
    const response = await page.goto("/en/design/tree/demo");
    test.skip(response?.status() === 404, "the demo only exists in development");
    const who = page.locator("[data-who]");
    await expect(page.locator("canvas").first()).toBeAttached({ timeout: 30_000 });
    await page.getByLabel("Exact day").fill("900");
    await page.getByLabel("The two of you").selectOption("bench");
    await expect(who).toContainText("on the bench");
    await page.getByText("What you two look like").click();
    await page.getByRole("group", { name: "One of you" }).getByLabel("Hair").selectOption("auburn");
    await page.getByLabel("Animals").selectOption("all");
    await page.getByLabel("Light").selectOption("night");
    await expect(who).toContainText("an owl");
    await page.getByLabel("The two of you").selectOption("none");
    await page.getByLabel("Animals").selectOption("chance");
    const seen = new Set<string>();
    for (let i = 0; i < 6; i += 1) {
      await page.getByRole("button", { name: "Visit again" }).click();
      seen.add((await who.textContent()) ?? "");
    }
    expect(seen.size).toBeGreaterThan(2);
    // a pose that needs a grown tree goes to the first day it can be
    await page.getByLabel("Exact day").fill("10");
    await page.getByLabel("The two of you").selectOption("swing");
    await expect(page.getByLabel("Exact day")).toHaveValue("300");
    await expect(who).toContainText("swing");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("playing moves the days on, and stops when asked", async ({ page }) => {
    const response = await page.goto("/en/design/tree/demo");
    test.skip(response?.status() === 404, "the demo only exists in development");
    await page.getByRole("button", { name: "Play the years" }).click();
    await expect.poll(async () => Number(await page.getByLabel("Exact day").inputValue())).toBeGreaterThan(5);
    await page.getByRole("button", { name: "Pause" }).click();
    const day = await page.getByLabel("Exact day").inputValue();
    await page.waitForTimeout(600);
    await expect(page.getByLabel("Exact day")).toHaveValue(day);
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });
  for (const old of ["world", "world/sky", "world/house/living-room", "world/grove"]) {
    test(`/${old} leads to the tree`, async ({ request }) => {
      const response = await request.get(`/fr/${old}`, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toMatch(/\/fr\/tree$/);
    });
  }
});
