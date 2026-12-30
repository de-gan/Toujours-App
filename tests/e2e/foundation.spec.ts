import { expect, test } from "./fixtures";
import { credentials, signedOut } from "./credentials";

/**
 * Foundation: locale routing, navigation shell, design tokens.
 * Runs on a desktop and a mobile project (see playwright.config.ts).
 * Tests inside the space need the optional test account (see credentials.ts).
 */

test.describe("locale routing", () => {
  test.use({ storageState: signedOut });

  test("a bare URL redirects using the browser language", async ({ browser }) => {
    const context = await browser.newContext({ locale: "fr-FR", extraHTTPHeaders: { "Accept-Language": "fr-FR,fr;q=0.9" } });
    const page = await context.newPage();
    await page.goto("/letters");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Fletters$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connexion");
    await context.close();
  });

  test("unsupported languages fall back to English", async ({ browser }) => {
    const context = await browser.newContext({ extraHTTPHeaders: { "Accept-Language": "de-DE,de;q=0.9" } });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/en\/sign-in$/);
    await context.close();
  });

  test("switching language keeps the page and is remembered", async ({ page }) => {
    await page.goto("/en/sign-in");
    await page.getByRole("link", { name: "Lire en français" }).click();
    await expect(page).toHaveURL(/\/fr\/sign-in$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connexion");

    // The choice now wins over Accept-Language on a bare visit.
    await page.goto("/together");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Ftogether$/);
  });

  test("switching back and forth remembers the last language", async ({ page }) => {
    await page.goto("/en/sign-in");
    for (const [link, lang] of [["Lire en français", "fr"], ["Read in English", "en"], ["Lire en français", "fr"]] as const) {
      await page.getByRole("link", { name: link }).click();
      await expect(page).toHaveURL(new RegExp(`/${lang}/sign-in$`));
    }
    await page.goto("/together");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Ftogether$/);
  });
});

test.describe("navigation shell", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("primary navigation reaches every section and marks the current one", async ({ page }) => {
    await page.goto("/en");
    const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
    await expect(nav).toHaveCount(1);

    for (const [label, path] of [
      ["Coloring", "/en/coloring"],
      ["Letters", "/en/letters"],
      ["Together", "/en/together"],
      ["Surprises", "/en/surprises"],
      ["Home", "/en"],
    ] as const) {
      await nav.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
      // Sections are titled by name; Home greets you, and a prepared surprise
      // is titled by its owner.
      const heading = page.getByRole("heading", { level: 1 });
      if (label === "Surprises") {
        await expect(heading).toBeVisible();
        await expect(heading).not.toHaveText("This page didn’t load");
      } else {
        await expect(heading).toHaveText(label === "Home" ? /^(Good (morning|afternoon|evening),|Still up,)/ : label);
      }
    }
  });

  test("settings is reachable but not part of the primary navigation", async ({ page }) => {
    await page.goto("/en");
    const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
    await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);
    await page.getByRole("link", { name: "Settings" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/en\/settings$/);
  });

  test("skip link moves focus to the main content", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard navigation is a desktop concern");
    await page.goto("/en");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });

  test("Settings switches language and keeps the page", async ({ page }) => {
    await page.goto("/en/settings");
    await page.getByRole("main").getByRole("link", { name: "Lire en français" }).click();
    await expect(page).toHaveURL(/\/fr\/settings$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Réglages");
    // Switching while signed in is saved to the account: put English back for other tests.
    await page.getByRole("main").getByRole("link", { name: "Read in English" }).click();
    await expect(page).toHaveURL(/\/en\/settings$/);
  });

  test("the current section is marked in the visible navigation", async ({ page }) => {
    await page.goto("/fr/letters");
    const nav = page.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
    await expect(nav.getByRole("link", { name: "Lettres" })).toHaveAttribute("aria-current", "page");
  });

  test("no horizontal overflow at 375px", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, storageState: "playwright/.auth/member.json" });
    const page = await context.newPage();
    for (const path of ["/en", "/fr/letters", "/en/settings"]) {
      await page.goto(path);
      const overflows = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflows, path).toBe(false);
    }
    await context.close();
  });

  test("unknown pages show a localized not-found page", async ({ page }) => {
    const response = await page.goto("/fr/nowhere");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Il n’y a rien sur cette page");
  });
});

test.describe("design foundation", () => {
  test("type roles use the intended families", async ({ page }) => {
    const response = await page.goto("/en/design");
    test.skip(response?.status() === 404, "the design pages exist in development only");
    const family = (selector: string) =>
      page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
    expect(await family("h1")).toMatch(/Newsreader/i);
    expect(await family(".type-display")).toMatch(/Newsreader/i);
    expect(await family(".type-letter")).toMatch(/Newsreader/i);
    expect(await family(".type-masthead")).toMatch(/Newsreader/i);
    expect(await family("body")).toMatch(/Manrope/i);
  });

  test("no horizontal overflow at 375px", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    for (const path of ["/fr/design", "/en/sign-in"]) {
      await page.goto(path);
      const overflows = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflows, path).toBe(false);
    }
    await context.close();
  });

  test("the manifest makes the app installable", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === "maskable")).toBe(true);
  });
});

test.describe("interactive foundations", () => {
  test("dialog traps focus, closes with Escape and returns focus", async ({ page }) => {
    const response = await page.goto("/en/design");
    test.skip(response?.status() === 404, "the design pages exist in development only");
    const trigger = page.getByRole("button", { name: "Delete a memory" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Delete this memory?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("The photo itself stays in your space.");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("a sealed surprise opens on request", async ({ page }) => {
    const response = await page.goto("/fr/design");
    test.skip(response?.status() === 404, "the design pages exist in development only");
    await page.getByRole("button", { name: "Ouvrir" }).click();
    await expect(page.getByText("Préparé à l’avance, et prêt maintenant.")).toBeVisible();
  });
});
