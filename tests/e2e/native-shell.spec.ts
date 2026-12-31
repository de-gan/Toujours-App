/**
 * The iOS app loads this same site and says so in its user agent. These tests
 * send that user agent from Chromium: they cover what the web side does with
 * it, not the app itself. Nothing here writes.
 */
import { devices } from "@playwright/test";
import { credentials, signedOut } from "./credentials";
import { expect, test, type Page } from "./fixtures";

const phone = devices["Pixel 7"].userAgent;
const app = `${phone} ToujoursApp/1.0 (iOS)`;

// Not the Letters page's own menu, which streams in later.
const tabs = (page: Page) => page.getByRole("navigation", { name: /^(Main|Principal)$/ }).getByRole("link");

test.use({ viewport: { width: 375, height: 812 } });

test.describe("in the app", () => {
  test.use({ userAgent: app });

  test("signed out, Surprises leads to a clean sign-in", async ({ browser }) => {
    const context = await browser.newContext({ storageState: signedOut, userAgent: app });
    const page = await context.newPage();
    await page.goto("/en/surprises");
    await expect(page).toHaveURL(/\/en\/sign-in$/);
    await expect(page.locator("html")).toHaveAttribute("data-shell", "ios");
    await context.close();
  });

  test("switching language rebuilds the page, and it is still the app", async ({ browser }) => {
    const context = await browser.newContext({ storageState: signedOut, userAgent: app });
    const page = await context.newPage();
    await page.goto("/en/sign-in");
    // Signed out, the switch saves nothing.
    await page.locator('a[hreflang="fr"]').click();
    await expect(page).toHaveURL(/\/fr\/sign-in$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator("html")).toHaveAttribute("data-shell", "ios");
    await context.close();
  });

  test.describe("signed in", () => {
    test.skip(!credentials, "needs a test account in .env.local");

    for (const lang of ["en", "fr"] as const) {
      test(`five equal tabs that fill the bar, without Surprises (${lang})`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await page.goto(`/${lang}/letters`);
        await expect(tabs(page)).toHaveCount(5);
        await expect(tabs(page).filter({ hasText: "Surprises" })).toHaveCount(0);
        const widths = await tabs(page).evaluateAll((links) => links.map((link) => link.getBoundingClientRect().width));
        for (const width of widths) expect(width).toBeCloseTo(64, 0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      });
    }

    test("nothing scrolls behind the clock", async ({ page }) => {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34 } });
      await page.goto("/en/together");
      await expect(page.locator("#bucket")).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 600));
      const strip = page.locator("[data-status-strip]");
      await expect(strip).toBeInViewport();
      expect(await strip.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 59 });
      // Solid, and the topmost thing there.
      const seen = await page.evaluate(() => {
        const top = document.elementFromPoint(187, 30);
        return { strip: !!top?.hasAttribute("data-status-strip"), colour: top && getComputedStyle(top).backgroundColor };
      });
      expect(seen.strip).toBe(true);
      expect(seen.colour).toMatch(/^rgb\(/);
    });

    test("the first paint already leaves Surprises out", async ({ browser, page }) => {
      const context = await browser.newContext({ storageState: await page.context().storageState(), userAgent: app, viewport: { width: 375, height: 812 } });
      const early = await context.newPage();
      // No bundles: only the prerendered page and its inline scripts run.
      await early.route(/\/_next\/static\/.*\.js/, (route) => route.abort());
      await early.goto("/en/letters", { waitUntil: "commit" });
      await expect(tabs(early).first()).toBeVisible();
      await expect(tabs(early)).toHaveCount(5);
      await context.close();
    });

    test("every Surprises page leads Home", async ({ page }) => {
      for (const path of ["surprises", "surprises/manage", "surprises/manage/00000000-0000-4000-8000-000000000000"]) {
        await page.goto(`/en/${path}`);
        await expect(page).toHaveURL(/\/en$/);
      }
    });

    test("Settings and the welcome letter don't mention it, and no present is sent to Home", async ({ page }) => {
      await page.goto("/en/settings");
      await expect(page.getByRole("checkbox", { name: /^Letters/ })).toBeVisible();
      await expect(page.getByRole("checkbox", { name: /^Presents/ })).toHaveCount(0);

      const home = await (await page.goto("/en"))!.text();
      expect(home).not.toMatch(/\\"kind\\":\\"present\\"/);
      // Opened again on purpose: closing it records nothing.
      await page.getByRole("button", { name: "Read the welcome note again" }).click();
      const letter = page.getByRole("dialog");
      await expect(letter.getByRole("listitem")).toHaveCount(5);
      await expect(letter.getByRole("heading", { name: "Surprises" })).toBeHidden();
    });
  });
});

test.describe("in a browser", () => {
  test.skip(!credentials, "needs a test account in .env.local");
  test.use({ userAgent: phone });

  test("nothing is left out", async ({ page }) => {
    await page.goto("/en/surprises");
    await expect(page).toHaveURL(/\/en\/surprises$/);
    await expect(tabs(page)).toHaveCount(6);
    await expect(page.locator("html")).not.toHaveAttribute("data-shell");
    // Notifications are the iPhone's: a browser keeps the choices, and offers nothing to allow.
    await page.goto("/en/settings");
    await expect(page.getByText("Notifications arrive in the Toujours app on your iPhone.")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /^Notes/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Allow notifications" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "App lock" })).toHaveCount(0);
    // A city is only searched for: a browser never offers the iPhone's location.
    await page.goto("/en/together");
    const city = page.getByRole("button", { name: /^(Your city|Choose my city)$/ });
    await expect(async () => {
      await city.click();
      await expect(page.getByRole("dialog").getByLabel("City", { exact: true })).toBeVisible({ timeout: 2_000 });
    }).toPass();
    await expect(page.getByRole("checkbox", { name: /iPhone’s location/ })).toHaveCount(0);
  });
});

test("the top bar makes room for the notch", async ({ page }) => {
  test.skip(!credentials, "needs a test account in .env.local");
  const wordmark = page.locator('a[href="/en"]:visible').first();
  await page.goto("/en/letters");
  const before = (await wordmark.boundingBox())!;

  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34 } });
  await expect.poll(async () => (await wordmark.boundingBox())!.y).toBeCloseTo(before.y + 59, 0);
});
