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
