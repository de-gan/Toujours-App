import { expect, test, type Browser, type Page } from "@playwright/test";
import { signedOut, worldCredentials } from "./credentials";

/**
 * The Moonlit Grove and its Heartwood. Lighting the tree and picking up a find
 * write to the world (once a day, paid), so they are covered by the SQL suite
 * (supabase/tests/world/09_heartwood.sql), which rolls back. Here:
 *
 * - the art review page (/design/heartwood: development only, in memory,
 *   never sends anything) for the tree, its panel, the find, the day's
 *   moments, visitors and secrets, the five stages on a phone, pausing and
 *   reduced motion (moments and secrets are paid, so the SQL suite
 *   10_grove_moments.sql covers what they write);
 * - the world test couple's own Grove (never a real couple's), read only: the
 *   locked view, or the tree once their world has one.
 */

const GROVE = "The Moonlit Grove, with the Heartwood at its heart";
const GROVE_FR = "Le Bosquet au clair de lune, avec le Cœur-du-Bois en son centre";

async function review(page: Page, query: string, lang: "en" | "fr" = "en") {
  const response = await page.goto(`/${lang}/design/heartwood?only=grove&${query}`);
  test.skip(response?.status() === 404, "the art review only exists in development");
  const scene = page.getByRole("region", { name: lang === "en" ? GROVE : GROVE_FR });
  await expect(scene).toBeVisible({ timeout: 30_000 });
  return scene;
}

const running = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);

test.describe("on the Grove's art page", () => {
  test.use({ storageState: signedOut });

  test("the tree, its panel and today's lights", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const scene = await review(page, "stage=3&lights=1&find=heart-leaf:roots");

    // The heading button names the stage; today's find waits at the roots.
    await expect(scene.getByRole("button", { name: /^The Heartwood\s*Coming to life$/ })).toBeVisible();
    await expect(scene.getByRole("button", { name: "Something is hidden here" })).toBeVisible();

    const tree = scene.getByRole("button", { name: "The Heartwood: Coming to life" });
    await tree.click();
    const panel = page.getByRole("dialog").last();
    await expect(panel).toContainText("Coming to life");
    await expect(panel).toContainText("Stage 3 of 5");
    await expect(panel).toContainText("Today’s lights");
    await expect(panel).toContainText("You left a light");
    await expect(panel).toContainText("You left your light today. Come back tomorrow.");
    await expect(panel).toContainText("Grown together");
    await expect(panel).not.toContainText("Something is hidden in the Grove today.");

    // Closing gives focus back to the tree.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(tree).toBeFocused();
  });

  test("a find that is out today, but not at this hour, says when it shows", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    // The dragonfly comes out by day and in the evening; it is night.
    let scene = await review(page, "stage=2&phase=night&find=dragonfly:stream&later=1");
    await expect(scene.getByRole("button", { name: "Something is hidden here" })).toHaveCount(0);
    await scene.getByRole("button", { name: "The Heartwood: Taking root" }).click();
    await expect(page.getByRole("dialog").last()).toContainText(
      "Something is hidden in the Grove today. It only shows itself by day or in the evening.",
    );

    scene = await review(page, "stage=2&phase=night&find=dragonfly:stream&later=1", "fr");
    await scene.getByRole("button", { name: "Le Cœur-du-Bois : Il prend racine" }).click();
    await expect(page.getByRole("dialog").last()).toContainText(
      "Quelque chose est caché dans le bosquet aujourd’hui. On ne le voit que le jour ou le soir.",
    );

    // By day it is there to pick up.
    scene = await review(page, "stage=2&phase=day&find=dragonfly:stream");
    await expect(scene.getByRole("button", { name: "Something is hidden here" })).toBeVisible();
  });

  test("today's moments: a visitor, a secret, and the count of what you have done", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    // Stage 3 by day: the songbird visits, and the reeds and the moss have something new.
    const scene = await review(page, "stage=3&secrets=waiting");
    const chip = scene.getByRole("button", { name: "Today in the Grove: 0 of 3 done. Show the next one" });
    await expect(chip).toBeVisible();

    const bird = scene.getByRole("button", { name: "Listen to the songbird" });
    await bird.click();
    await expect(page.getByText("A songbird joins your collection")).toBeVisible();
    await expect(bird).toHaveCount(0);
    await expect(scene.locator('[data-moment="songbird"][data-done]')).toHaveCount(1);
    await expect(scene.getByRole("button", { name: "Today in the Grove: 1 of 3 done. Show the next one" })).toBeVisible();

    // The chip shows the way to the next one.
    await scene.getByRole("button", { name: /^Today in the Grove: 1 of 3/ }).click();
    await expect(scene.getByRole("button", { name: "Look closer at the reeds" })).toBeFocused();

    // Only the nest's secret is out by day: found, it opens its panel, then stays in the scene.
    await expect(scene.getByRole("button", { name: "Something glimmers here" })).toHaveCount(1);
    await scene.getByRole("button", { name: "Something glimmers here" }).click();
    const panel = page.getByRole("dialog").last();
    await expect(panel).toContainText("You found a feather from the nest");
    await panel.getByRole("button", { name: "Lovely" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(scene.locator('[data-secret="nest-feather"][data-done]')).toHaveCount(1);

    // The tree's panel lists the day: who did what, and the secrets still waiting by their hints.
    await scene.getByRole("button", { name: "The Heartwood: Coming to life" }).click();
    const tree = page.getByRole("dialog").last();
    await expect(tree).toContainText("Today’s moments");
    await expect(tree).toContainText("You did this");
    await expect(tree).toContainText("A feather from the nest");
    await expect(tree).toContainText("The moonflowers are waiting for the night.");
  });

  test("when everything is done, the chip says so", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const scene = await review(page, "stage=1&moments=glowing-dew&done=me");
    await scene.getByRole("button", { name: /^Today in the Grove: 1 of 1/ }).click();
    await expect(page.getByText("You’ve shared everything the Grove has today. Come back tomorrow.")).toBeVisible();
    await expect(scene.locator("button[data-moment]")).toHaveCount(0);
  });

  test("the first visit's welcome: one card, closed once, and remembered", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const scene = await review(page, "stage=3&welcome=1");
    const welcome = scene.getByRole("region", { name: "Welcome to the Moonlit Grove" });
    await expect(welcome).toBeVisible();
    const step = welcome.getByRole("button", { name: "Step in" });
    await expect(step).toBeFocused();
    await step.click();
    await expect(welcome).toHaveCount(0);
    // Closed on this device: not again, even where the server would still welcome you.
    await page.reload();
    await expect(scene.getByRole("button", { name: /^Today in the Grove/ })).toBeVisible({ timeout: 30_000 });
    await expect(scene.getByRole("region", { name: "Welcome to the Moonlit Grove" })).toHaveCount(0);
  });

  test("the welcome closes by itself when you do something, and never shows uninvited", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const scene = await review(page, "stage=3&welcome=1");
    await expect(scene.getByRole("region", { name: "Welcome to the Moonlit Grove" })).toBeVisible();
    // One the card doesn't cover (it sits over the tree, the songbird under it).
    await scene.getByRole("button", { name: "Look closer at the reeds" }).click();
    await expect(scene.getByRole("region", { name: "Welcome to the Moonlit Grove" })).toHaveCount(0);
    // A fresh page without the server's welcome shows none.
    await page.evaluate(() => window.localStorage.clear());
    await review(page, "stage=3");
    await expect(page.getByRole("region", { name: "Welcome to the Moonlit Grove" })).toHaveCount(0);
  });

  test("the tree's panel keeps the story: firsts with who and when, in order", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const scene = await review(page, "stage=4&met=1&secrets=found");
    await scene.getByRole("button", { name: "The Heartwood: Flourishing" }).click();
    const panel = page.getByRole("dialog").last();
    await expect(panel).toContainText("Kept in the wood");
    const story = panel.getByRole("list").filter({ hasText: "The Grove opened" });
    const lines = await story.getByRole("listitem").allInnerTexts();
    expect(lines[0]).toContain("The Grove opened");
    expect(lines.findIndex((l) => l.includes("A new stage: Taking root"))).toBeLessThan(lines.findIndex((l) => l.includes("A new stage: Flourishing")));
    expect(lines.some((l) => l.startsWith("The first visitor: "))).toBe(true);
    expect(lines.some((l) => l.startsWith("The first secret: "))).toBe(true);
    expect(lines.some((l) => l.includes("Camille"))).toBe(true);
  });

  test("Home's Heartwood widget: each stage, the latest change, and before the Grove opens", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const response = await page.goto("/en/design/heartwood?widget=1&near=1");
    test.skip(response?.status() === 404, "the art review only exists in development");
    const cards = page.locator("section[aria-labelledby=home-heartwood]");
    await expect(cards).toHaveCount(8);
    const first = cards.first();
    await expect(first).toContainText("A little beginning");
    await expect(first).toContainText("Lately");
    await expect(first).toContainText("Something about it feels close to changing.");
    await expect(first.getByRole("img", { name: "The Heartwood, a little beginning, day" })).toBeVisible();
    await expect(first.getByRole("link", { name: "Visit the Heartwood" })).toHaveAttribute("href", "/en/world/grove");
    // Nothing in the picture moves: Home stays still.
    expect(await first.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length)).toBe(0);
    const locked = cards.last();
    await expect(locked).toContainText("The Moonlit Grove opens as your world grows.");
    await expect(locked.getByRole("link", { name: "See what opens it" })).toHaveAttribute("href", "/en/world/explore");
  });

  test("before it opens: the locked Grove points to the map", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const scene = await review(page, "locked=1");
    await expect(scene.getByRole("heading", { name: "The Grove isn’t open yet" })).toBeVisible();
    await expect(scene.getByRole("link", { name: "See what opens it" })).toHaveAttribute("href", "/en/world/explore");
    await expect(scene.getByRole("button", { name: /^The Heartwood/ })).toHaveCount(0);
  });

  test("every stage fits a phone and pans sideways from the tree", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "the phone run");
    test.setTimeout(120_000);
    const context = await browser.newContext({ storageState: signedOut, viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    for (const stage of [1, 2, 3, 4, 5]) {
      for (const phase of ["day", "night"]) {
        const scene = await review(page, `stage=${stage}&phase=${phase}`);
        // As in the Meadow: the scroller holding the stage.
        const metrics = await scene.evaluate((section) => {
          const el = section.querySelector("[data-scroller]") as HTMLElement;
          const stage = el.firstElementChild as HTMLElement;
          return { page: document.documentElement.scrollWidth, wider: stage.offsetWidth > el.clientWidth };
        });
        expect(metrics.page, `stage ${stage} ${phase}: no page scroll`).toBeLessThanOrEqual(320);
        expect(metrics.wider, `stage ${stage} ${phase}: the scene pans`).toBe(true);
        // Once hydrated, it starts at the Heartwood rather than the left edge.
        await expect
          .poll(() => scene.evaluate((section) => (section.querySelector("[data-scroller]") as HTMLElement).scrollLeft), { message: `stage ${stage} ${phase}: starts at the tree` })
          .toBeGreaterThan(0);
        // The tree's button stays reachable.
        await expect(scene.getByRole("button", { name: /^The Heartwood: / })).toBeAttached();
      }
    }
    await context.close();
  });

  test("quiet motion: a few things at once, paused when hidden, none when reduced", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the desktop run");
    const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const scene = await review(page, "stage=5&phase=night");

    // The fullest scene (stage 5, at night) stays within the Meadow's budget
    // (about 65 running, measured 2026-12-20).
    await expect.poll(() => running(page)).toBeGreaterThan(0);
    expect(await running(page)).toBeLessThanOrEqual(75);

    // A hidden tab pauses everything.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(scene).toHaveAttribute("data-paused", "");
    await expect.poll(() => running(page)).toBe(0);
    await context.close();

    // Reduced motion: nothing moves at all.
    const still = await browser.newContext({ storageState: signedOut, viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const quiet = await still.newPage();
    await review(quiet, "stage=5&phase=night");
    await expect.poll(() => running(quiet)).toBe(0);
    await still.close();
  });
});

async function signIn(browser: Browser, account: { email: string; password: string }, options = {}): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  return page;
}

test("the Grove on your own world: locked until it opens, then the tree", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "the desktop run");
  test.setTimeout(120_000);
  const page = await signIn(browser, worldCredentials!.a);

  await page.goto("/en/world/grove");
  const scene = page.getByRole("region", { name: GROVE });
  await expect(scene).toBeVisible({ timeout: 30_000 });
  const locked = scene.getByRole("heading", { name: "The Grove isn’t open yet" });
  const tree = scene.getByRole("button", { name: /^The Heartwood: / });
  await expect(locked.or(tree)).toBeVisible();

  if (await locked.isVisible()) {
    // Not open yet: the map has no way in, and the Grove points back to it.
    await scene.getByRole("link", { name: "See what opens it" }).click();
    await expect(page).toHaveURL(/\/en\/world\/explore$/);
    await expect(page.getByRole("heading", { name: "The Meadow" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Enter the Grove" })).toHaveCount(0);
  } else {
    // Open: the tree's panel reads the shared state, and the map leads back in.
    await tree.click();
    await expect(page.getByRole("dialog").last()).toContainText(/Stage [1-5] of 5/);
    await page.keyboard.press("Escape");
    await page.goto("/en/world/explore");
    await page.getByRole("link", { name: "Enter the Grove" }).click();
    await expect(page).toHaveURL(/\/en\/world\/grove$/);
    await expect(page.getByRole("region", { name: GROVE })).toBeVisible({ timeout: 30_000 });
  }
  await page.context().close();
});

test("today's moments on a phone, in French: the chip pans to the next one", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "the phone run");
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  try {
    // Night at stage 5: the moth among the moonflowers, far to the left of the tree.
    const scene = await review(page, "stage=5&phase=night&moments=moth,moss-sprout&secrets=waiting", "fr");
    const chip = scene.getByRole("button", { name: "Aujourd’hui au bosquet : 0 sur 2 faits. Montrer le suivant" });
    await expect(chip).toBeVisible();
    const chipBox = (await chip.boundingBox())!;
    const tree = (await scene.locator("button[aria-pressed]").first().boundingBox())!;
    expect(chipBox.x).toBeGreaterThanOrEqual(tree.x + tree.width);

    await chip.tap();
    const moth = scene.getByRole("button", { name: "Regarder la phalène" });
    await expect(moth).toBeFocused();
    await expect.poll(async () => (await moth.boundingBox())!.x).toBeGreaterThanOrEqual(0);
    const box = (await moth.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    // Never under the navigation.
    const nav = (await page.getByRole("navigation").last().boundingBox())!;
    expect(box.y + box.height / 2).toBeLessThan(nav.y);

    await moth.tap();
    await expect(page.getByText("Une phalène pâle rejoint votre collection")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally {
    await context.close();
  }
});

test("the Grove on a phone, in French", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "mobile", "the phone run");
  test.setTimeout(120_000);
  const page = await signIn(browser, worldCredentials!.b, { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  await page.goto("/fr/world/grove");
  const scene = page.getByRole("region", { name: GROVE_FR });
  await expect(scene).toBeVisible({ timeout: 30_000 });
  await expect(
    scene.getByRole("heading", { name: "Le bosquet n’est pas encore ouvert" }).or(scene.getByRole("button", { name: /^Le Cœur-du-Bois : / })),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.context().close();
});
