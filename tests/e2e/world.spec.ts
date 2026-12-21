import { expect, test, type Browser, type Page } from "@playwright/test";
import { signedOut, worldCredentials } from "./credentials";

/**
 * Our Little World, on the world test couple's own space (never a real
 * couple's). Only steps that cost nothing and can repeat every run: looking
 * around, the panels, decorating and cancelling, and moving a decoration that
 * is already placed (the partner sees it move without reloading). Planting,
 * watering and rewards are covered by the SQL suites, which roll back.
 */

test.describe.configure({ mode: "serial" });

async function open(browser: Browser, account: { email: string; password: string }, lang: "en" | "fr", options = {}): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  await page.goto(`/${lang}/world`);
  return page;
}

test("the meadow: look around, panels, decorating", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(120_000);
  const page = await open(browser, worldCredentials!.a, "en");
  const scene = page.getByRole("region", { name: "The Meadow: your garden" });
  await expect(scene).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-hud="dew"]')).toContainText(/\d/);

  // The cottage leads to the shop.
  await scene.getByRole("button", { name: "Your cottage" }).click();
  const panel = page.getByRole("dialog").last();
  await expect(panel).toContainText("Your cottage");
  await panel.getByRole("button", { name: "Open the shop" }).click();
  await expect(page.getByRole("dialog").last()).toContainText("The garden shop");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // History and today.
  await page.getByRole("button", { name: "Garden history" }).click();
  await expect(page.getByRole("dialog").last()).toContainText("Garden history");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Today: \d of \d done$/ }).click();
  await expect(page.getByRole("dialog").last()).toContainText("This week, together");
  await page.keyboard.press("Escape");

  // Decorating, then leaving without saving changes nothing.
  await page.getByRole("button", { name: "Decorate" }).click();
  await expect(page.getByText("Decorating")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Decorate" })).toBeVisible();
  await page.context().close();
});

test("the meadow fits a phone and pans sideways", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "mobile", "phone layout");
  const page = await open(browser, worldCredentials!.a, "en", { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
  const scene = page.getByRole("region", { name: "The Meadow: your garden" });
  await expect(scene).toBeVisible({ timeout: 30_000 });
  // The scene is wider than the phone, starts mid-garden, and never pans past its edges.
  const metrics = await scene.evaluate((section) => {
    const el = section.querySelector("[data-scroller]") as HTMLElement;
    return { left: el.scrollLeft, width: el.scrollWidth, client: el.clientWidth, stage: (el.firstElementChild as HTMLElement).offsetWidth };
  });
  expect(metrics.stage).toBeGreaterThan(metrics.client);
  expect(metrics.width).toBe(metrics.stage);
  expect(metrics.left).toBeGreaterThan(0);
  // Every HUD control stays on screen.
  for (const name of [/^Today/, "Garden history", "Decorate"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box && box.x + box.width).toBeLessThanOrEqual(320);
  }
  await page.context().close();
});

test("partners share the garden live, in their own language", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(120_000);
  const a = await open(browser, worldCredentials!.a, "en");
  const b = await open(browser, worldCredentials!.b, "fr");
  await expect(a.getByRole("region", { name: "The Meadow: your garden" })).toBeVisible({ timeout: 30_000 });
  await expect(b.getByRole("region", { name: "La Prairie : votre jardin" })).toBeVisible({ timeout: 30_000 });
  await expect(b.getByRole("button", { name: "Votre chaumière" })).toBeVisible();

  const placed = a.locator("[data-decor-slot]").first();
  test.skip((await placed.count()) === 0, "the test garden has no placed decoration to move");
  const id = await placed.getAttribute("aria-label");

  // A moves it to another lit spot and saves.
  await a.getByRole("button", { name: "Decorate" }).click();
  await a.locator("[data-decor-slot]").first().click();
  const target = a.getByRole("button", { name: /: place .+ here$/ }).first();
  const slot = await target.getAttribute("data-slot");
  expect(slot).toBeTruthy();
  await target.click();
  await a.getByRole("button", { name: "Save" }).click();
  await expect(a.getByText("The garden is arranged.")).toBeVisible({ timeout: 15_000 });
  await expect(a.locator(`[data-decor-slot="${slot}"]`)).toHaveAttribute("aria-label", id!);

  // B sees it arrive without reloading, and it is still there after one.
  await expect(b.locator(`[data-decor-slot="${slot}"]`)).toBeVisible({ timeout: 10_000 });
  await b.reload();
  await expect(b.locator(`[data-decor-slot="${slot}"]`)).toBeVisible({ timeout: 30_000 });
  await a.context().close();
  await b.context().close();
});

test("the sky: from the garden, your stars, panels, arranging", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(120_000);
  const page = await open(browser, worldCredentials!.a, "en");
  await page.getByRole("link", { name: "Constellation" }).click();
  await expect(page).toHaveURL(/\/en\/world\/sky$/);
  await expect(page.getByRole("group", { name: "Your sky: a map of your stars" })).toBeVisible({ timeout: 30_000 });

  // Every star earned, newest first; one opens in the panel.
  await page.getByRole("button", { name: /^Your stars: / }).click();
  const list = page.getByRole("dialog").last();
  await expect(list).toContainText("Your stars");
  await list.getByRole("listitem").first().getByRole("button").click();
  const star = page.getByRole("dialog").last();
  await expect(star.getByRole("button", { name: "Personalize" })).toBeVisible();
  await expect(star).toContainText("Earned");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Arranging, then leaving without saving changes nothing.
  await page.getByRole("button", { name: "Arrange" }).click();
  await expect(page.getByText("Arranging the sky")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText(/Tap two stars to join them/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Arrange" })).toBeVisible();
  await page.context().close();
});

test("partners see a constellation renamed live, in their own language", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(150_000);
  const a = await open(browser, worldCredentials!.a, "en");
  const b = await open(browser, worldCredentials!.b, "fr");
  await a.goto("/en/world/sky");
  await b.goto("/fr/world/sky");
  const labelA = a.locator("[data-constellation]").first();
  const labelB = b.locator("[data-constellation]").first();
  await expect(a.getByRole("group", { name: "Your sky: a map of your stars" })).toBeVisible({ timeout: 30_000 });
  test.skip((await labelA.count()) === 0, "the test couple has no constellation drawn yet");
  await expect(labelB).toBeVisible({ timeout: 30_000 });

  const name = `Test ${Date.now().toString(36)}`;
  await labelA.click();
  const panel = a.getByRole("dialog").last();
  await panel.getByRole("button", { name: "Name and describe" }).click();
  await panel.getByLabel("Name").fill(name);
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("heading", { name })).toBeVisible();
  // The partner's sky follows without reloading.
  await expect(labelB).toHaveText(name, { timeout: 20_000 });
  await labelB.click();
  await expect(b.getByRole("dialog").last()).toContainText("Constellation");
  await expect(b.getByRole("dialog").last().getByRole("button", { name: "Nommer et décrire" })).toBeVisible();
  await a.context().close();
  await b.context().close();
});

test("progress: level and dewdrops, the map and the collection", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(150_000);
  const page = await open(browser, worldCredentials!.a, "en");
  await expect(page.locator('[data-hud="dew"]')).toContainText(/\d/, { timeout: 30_000 });

  // The level chip opens what the next level brings; the dewdrops, their ledger.
  await page.getByRole("button", { name: /XP to the next level|highest level/ }).click();
  await expect(page.getByRole("dialog").last()).toContainText("Your world");
  await page.keyboard.press("Escape");
  await page.locator('[data-hud="dew"]').click();
  await expect(page.getByRole("dialog").last()).toContainText("Dewdrops");
  await expect(page.getByRole("dialog").last()).toContainText("Recent");
  await page.keyboard.press("Escape");

  // The map: three places, the Meadow open, the others with what opens them.
  await page.getByRole("navigation", { name: "Our world" }).getByRole("link", { name: "Explore" }).click();
  await expect(page.getByRole("heading", { name: "The Meadow" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("article", { name: "The Meadow: Open" })).toBeVisible();
  await expect(page.getByRole("article", { name: /The Moonlit Grove: / })).toContainText(/To open it|Open/);

  // The collection: tabs, filters, details.
  await page.getByRole("navigation", { name: "Our world" }).getByRole("link", { name: "Collection" }).click();
  await expect(page.getByRole("tab", { name: /Flowers/ })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
  await page.getByRole("tab", { name: /Achievements/ }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Garden");
  await page.getByRole("button", { name: "Not yet", exact: true }).click();
  await expect(page.getByRole("button", { name: "Not yet", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: /Finds/ }).click();
  await page.getByRole("tabpanel").getByRole("listitem").first().getByRole("button").click();
  await expect(page.getByRole("dialog")).toContainText("Rarity");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.context().close();
});

test("the map and the collection, on a phone and in French", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "mobile", "the phone run");
  test.setTimeout(120_000);
  const page = await open(browser, worldCredentials!.b, "fr", { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  await page.goto("/fr/world/explore");
  await expect(page.getByRole("heading", { name: "La Prairie" })).toBeVisible({ timeout: 30_000 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(375);
  await page.goto("/fr/world/collection");
  await page.getByRole("tab", { name: /Ciel/ }).click();
  await page.getByRole("tabpanel").getByRole("button").nth(3).click();
  await expect(page.getByRole("dialog")).toContainText("Rareté");
  await page.keyboard.press("Escape");
  // The Grove: ten visitors and four secrets, each a silhouette with a hint until it is found.
  await page.getByRole("tab", { name: /Bosquet/ }).click();
  await expect(page.getByRole("tabpanel").getByRole("listitem")).toHaveCount(14);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.context().close();
});

test("Home's world widget leads into the world", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  test.setTimeout(120_000);
  const page = await open(browser, worldCredentials!.a, "en");
  await page.goto("/en");
  const widget = page.locator("section[aria-labelledby=home-world]");
  // The widget is on Robin's Home (added from the widget library); nobody's Home gets it by default.
  await expect(page.getByRole("button", { name: "Edit Home" })).toBeVisible({ timeout: 30_000 });
  test.skip((await widget.count()) === 0, "the world widget isn't on this Home");
  await expect(widget).toContainText(/Level \d+/);
  await expect(widget).toContainText("Today");
  await expect(widget.getByRole("img", { name: /Your garden, (day|evening|night)/ })).toBeVisible();
  await widget.getByRole("link", { name: "Open our world" }).click();
  await expect(page).toHaveURL(/\/en\/world$/);
  await expect(page.locator('[data-hud="dew"]')).toBeVisible({ timeout: 30_000 });
  await page.context().close();
});

test("the Heartwood widget: added from the library, never by default, then removed", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the world test couple's Home");
  test.setTimeout(120_000);
  // Camille's Home (the world test couple's partner): Robin's is the world widget's test.
  const page = await open(browser, worldCredentials!.b, "en");
  const card = page.locator("section[aria-labelledby=home-heartwood]");
  const bar = page.getByRole("region", { name: "Editing your Home" });
  let added = false;
  try {
    await page.goto("/en");
    await expect(page.getByRole("button", { name: "Edit Home" })).toBeVisible({ timeout: 30_000 });
    test.skip((await card.count()) > 0, "the Heartwood widget is already on this Home");
    await page.getByRole("button", { name: "Edit Home" }).click();
    await bar.getByRole("button", { name: "Add widget" }).click();
    const library = page.getByRole("dialog", { name: "Add a widget" });
    await expect(library).toContainText("The tree in the Moonlit Grove");
    await library.getByRole("button", { name: "Add The Heartwood" }).click();
    added = true;
    await expect(page.getByRole("dialog")).toBeHidden();
    await bar.getByRole("button", { name: "Done" }).click();
    await expect(bar).toBeHidden();

    // Their world has no Heartwood yet: the card says so and leads to the map; once it has one, to the Grove.
    await expect(card).toBeVisible({ timeout: 30_000 });
    await expect(card.getByRole("link", { name: "See what opens it" }).or(card.getByRole("link", { name: "Visit the Heartwood" }))).toBeVisible();
    await page.reload();
    await expect(card).toBeVisible({ timeout: 30_000 });
  } finally {
    if (added) {
      await page.goto("/en");
      await page.getByRole("button", { name: "Edit Home" }).click();
      await page.getByRole("button", { name: "Options for The Heartwood" }).click();
      await page.getByRole("dialog", { name: "The Heartwood" }).getByRole("button", { name: "Remove from Home" }).click();
      await bar.getByRole("button", { name: "Done" }).click();
      await expect(card).toHaveCount(0);
    }
    await page.context().close();
  }
});
