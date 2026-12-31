import { expect, test, type Browser, type Page } from "./fixtures";
import { signedOut, worldCredentials } from "./credentials";

/**
 * The colouring book.
 *
 * - On the design page (development only, in memory): the colouring screen
 *   and photo conversion, start to finish. Nothing is sent.
 * - With the world test couple (never a real couple's space), serially:
 *   saving, keeping a photo private, and colouring together.
 */

/** A 600 × 800 picture drawn in the page: a red heart on a pale ground, with a dark band. */
const samplePhoto = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 800;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#f2dfc8";
    c.fillRect(0, 0, 600, 800);
    c.fillStyle = "#2d5a4a";
    c.fillRect(0, 620, 600, 180);
    c.fillStyle = "#b3283d";
    c.beginPath();
    c.moveTo(300, 560);
    c.bezierCurveTo(20, 340, 140, 130, 300, 280);
    c.bezierCurveTo(460, 130, 580, 340, 300, 560);
    c.fill();
    return canvas.toDataURL("image/png").split(",")[1];
  });

const sheet = (page: Page) => page.getByRole("application");
const filledCount = (page: Page) => page.locator("[data-area]").evaluateAll((all) => all.filter((area) => (area as SVGPathElement).style.fill).length);

/** Fills with the keyboard: N finds an area, Enter fills it and finds the next. */
async function fill(page: Page, times: number) {
  await sheet(page).focus();
  await page.keyboard.press("n");
  for (let i = 0; i < times; i++) await page.keyboard.press("Enter");
}

async function choosePhoto(page: Page) {
  const buffer = Buffer.from(await samplePhoto(page), "base64");
  // A photo chosen before the page has hydrated goes unnoticed: choose it again.
  await expect(async () => {
    await page.locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer });
    await expect(page.getByRole("application")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
}

test.describe("on the design page", () => {
  test.use({ storageState: signedOut });

  const open = async (page: Page, lang: "en" | "fr" = "en") => {
    const response = await page.goto(`/${lang}/design/coloring`);
    test.skip(response?.status() === 404, "the design page only exists in development");
  };

  test("tapping fills only the chosen colour, undo takes it back, and the end is celebrated", async ({ page, isMobile }) => {
    await open(page);
    await page.getByRole("button", { name: /^Mountain lake/ }).click();
    await expect(page.getByRole("heading", { name: "Mountain lake" })).toBeVisible();

    /** The middle of an empty area's number: of the chosen colour, or of another. */
    const spot = (matching: boolean) =>
      page.evaluate((matching) => {
        const chosen = document.querySelector<HTMLElement>('[data-color][aria-pressed="true"]')!.dataset.color!;
        const numbers = [...document.querySelectorAll("[role=application] text")];
        for (const [i, number] of numbers.entries()) {
          const box = number.getBoundingClientRect();
          const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
          if (box.width < 7 || document.elementFromPoint(x, y)?.getAttribute("data-area") !== String(i)) continue;
          if ((Number(number.textContent) - 1 === Number(chosen)) === matching) return { x, y };
        }
        throw new Error("nothing to tap");
      }, matching);
    const tap = ({ x, y }: { x: number; y: number }) => (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));

    await expect.poll(() => page.locator("[role=application] text").first().evaluate((n) => (n as SVGTextElement).style.fontSize)).not.toBe("");
    await tap(await spot(false));
    expect(await filledCount(page)).toBe(0);
    await tap(await spot(true));
    await expect.poll(() => filledCount(page)).toBe(1);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => filledCount(page)).toBe(0);

    const areas = await page.locator("[data-area]").count();
    await fill(page, areas);
    await expect(page.getByRole("heading", { name: "Finished", exact: true })).toBeVisible();

    if (!isMobile) {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Save the picture" }).click();
      expect((await download).suggestedFilename()).toBe("Mountain lake.png");
    }
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Start over" }).click();
    await page.getByRole("dialog").last().getByRole("button", { name: "Start over" }).click();
    await expect.poll(() => filledCount(page)).toBe(0);
  });

  test("a photo becomes a page, in French at 320 px", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "the phone run");
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, "fr");
    await choosePhoto(page);
    await page.getByRole("button", { name: "En faire un coloriage" }).click();
    await expect(page.getByText(/\d+ zones · \d+ couleurs/)).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Détaillé" }).click();
    await expect(page.getByText(/\d+ zones · \d+ couleurs/)).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

    await page.getByRole("button", { name: "Enregistrer et colorier" }).click();
    await expect(page.getByText("Donnez-lui un titre.")).toBeVisible();
    await page.getByLabel("Titre").fill("Un cœur");
    await page.getByRole("button", { name: "Enregistrer et colorier" }).click();
    await expect(sheet(page)).toBeVisible();
    const areas = await page.locator("[data-area]").count();
    expect(areas).toBeGreaterThanOrEqual(3);

    // The photo comes back once the picture is finished, not before.
    const photo = page.getByRole("button", { name: "Voir la photo" });
    await expect(photo).toHaveCount(0);
    await fill(page, areas);
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(600);
    const [drawing, beside] = [await sheet(page).boundingBox(), await photo.boundingBox()];
    expect(Math.abs(drawing!.height - beside!.height)).toBeLessThanOrEqual(1);
    expect(beside!.y).toBeGreaterThanOrEqual(drawing!.y + drawing!.height - 1);
  });
});

test.describe("cancelling a photo, on the design page", () => {
  test.use({ storageState: signedOut });

  test("cancel forgets the photo and its settings, at either step", async ({ page }) => {
    const response = await page.goto("/en/design/coloring");
    test.skip(response?.status() === 404, "the design page only exists in development");
    const choose = page.getByRole("button", { name: /^Choose a photo One clear/ });
    const cancel = page.getByRole("button", { name: "Cancel", exact: true });

    await choosePhoto(page);
    await cancel.click();
    await expect(choose).toBeVisible();

    await choosePhoto(page);
    await page.getByRole("button", { name: "Turn it into a page" }).click();
    await page.getByLabel("Title").fill("Not this one");
    await cancel.click();
    await expect(choose).toBeVisible();

    await choosePhoto(page);
    await page.getByRole("button", { name: "Turn it into a page" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("");
    await expect(page.getByText(/\d+ areas · \d+ colors/)).toBeVisible({ timeout: 30_000 });
  });
});

test.describe.serial("in the test couple's book", () => {
  test.skip(!worldCredentials, "needs the world test couple");
  // One run writes: both projects share the couple.
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== "mobile", "the phone run"));

  async function signIn(browser: Browser, who: "a" | "b") {
    const context = await browser.newContext({ storageState: signedOut });
    const page = await context.newPage();
    await page.goto("/en/sign-in");
    await page.getByLabel("Email").fill(worldCredentials![who].email);
    await page.locator('input[type="password"]').fill(worldCredentials![who].password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/(en|fr)$/, { timeout: 30_000 });
    return page;
  }

  /** A coloring's card on the book's page (or on Finished). */
  const card = (page: Page, title: string) => page.getByRole("link", { name: title }).filter({ visible: true });

  async function remove(page: Page, path: string) {
    await page.goto(path);
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Remove" }).click();
    await page.getByRole("dialog").last().getByRole("button", { name: "Remove" }).click();
    await page.waitForURL(/\/coloring(\/finished)?$/);
  }

  test("a photo page is private until shared, then both colour it, live", async ({ browser }) => {
    test.setTimeout(150_000);
    const [a, b] = await Promise.all([signIn(browser, "a"), signIn(browser, "b")]);
    const title = `Heart ${Date.now()}`;
    let path = "";
    try {
      await a.goto("/en/coloring/create");
      await choosePhoto(a);
      await a.getByRole("button", { name: "Turn it into a page" }).click();
      await expect(a.getByText(/\d+ areas · \d+ colors/)).toBeVisible({ timeout: 30_000 });
      await a.getByLabel("Title").fill(title);
      // Shared unless they say otherwise; the photo's hint follows.
      const share = a.getByRole("checkbox", { name: /^Share it with/ });
      await expect(share).toBeChecked();
      await expect(a.getByText("for both of you")).toBeVisible();
      await share.uncheck();
      await expect(a.getByText("Only you see it, unless you share the coloring.")).toBeVisible();
      await a.getByRole("button", { name: "Save and start coloring" }).click();
      await a.waitForURL(/\/coloring\/[0-9a-f-]{36}$/, { timeout: 45_000 });
      path = new URL(a.url()).pathname;
      await expect(a.getByRole("heading", { name: title })).toBeVisible();

      // One fill, saved, and still there after a reload.
      await fill(a, 1);
      await expect.poll(() => filledCount(a)).toBe(1);
      await a.waitForTimeout(2500);
      await a.reload();
      await expect.poll(() => filledCount(a)).toBe(1);

      // Private: the partner sees neither the page nor its card.
      await b.goto(path);
      await expect(b.locator("[data-coloring-screen]")).toHaveCount(0);
      await b.goto("/en/coloring");
      await expect(b.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(b.getByText(title)).toHaveCount(0);

      // Shared: it appears for them by itself, without the photo.
      await a.getByRole("button", { name: "More", exact: true }).click();
      await a.getByRole("button", { name: /^Color it with/ }).click();
      await expect(b.getByText(title)).toBeVisible({ timeout: 20_000 });
      await b.getByText(title).click();
      await expect(b.locator("[data-coloring-screen]")).toBeVisible();
      await expect.poll(() => filledCount(b)).toBe(1);
      await b.getByRole("button", { name: "More", exact: true }).click();
      await expect(b.getByRole("button", { name: "Start over" })).toBeVisible();
      await expect(b.getByRole("button", { name: "See the photo" })).toHaveCount(0);
      await expect(b.getByRole("button", { name: "Remove" })).toHaveCount(0);
      await b.keyboard.press("Escape");
      await expect(a.getByText(/is coloring too$/)).toBeVisible({ timeout: 20_000 });

      // They finish it; both see it finished.
      await fill(b, await b.locator("[data-area]").count());
      await expect(b.getByRole("heading", { name: "Finished", exact: true })).toBeVisible();
      await expect(a.getByRole("heading", { name: "Finished", exact: true })).toBeVisible({ timeout: 20_000 });

      // The photo it came from appears beside it for both, by itself.
      for (const page of [a, b]) {
        const photo = page.getByRole("button", { name: "See the photo" });
        await expect(photo).toBeVisible({ timeout: 20_000 });
        await expect.poll(() => photo.locator("img").evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      }
      // Its address ran out meanwhile: a new one is asked for (they differ by the second).
      let refused = 0;
      await a.route("**/storage/v1/object/sign/**", async (route) => {
        refused++;
        await new Promise((resolve) => setTimeout(resolve, 1200));
        await route.abort();
      }, { times: 1 });
      await a.reload();
      const beside = a.getByRole("button", { name: "See the photo" }).locator("img");
      await expect.poll(() => beside.evaluate((element) => (element as HTMLImageElement).naturalWidth), { timeout: 15_000 }).toBeGreaterThan(0);
      expect(refused).toBe(1);
      await a.getByRole("button", { name: "See the photo" }).click();
      const image = a.getByRole("dialog").last().getByRole("img", { name: title });
      await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    } finally {
      if (path) {
        await remove(a, path);
        await expect(a.getByRole("link", { name: title })).toHaveCount(0);
        await expect(a.locator("[data-coloring-screen]").filter({ visible: true })).toHaveCount(0);
      }
      await Promise.all([a.context().close(), b.context().close()]);
    }
  });

  test("a photo page is shared from the start when the box stays ticked", async ({ browser }) => {
    test.setTimeout(120_000);
    const [a, b] = await Promise.all([signIn(browser, "a"), signIn(browser, "b")]);
    const title = `Ours ${Date.now()}`;
    let path = "";
    try {
      await a.goto("/en/coloring/create");
      await choosePhoto(a);
      await a.getByRole("button", { name: "Turn it into a page" }).click();
      await expect(a.getByText(/\d+ areas · \d+ colors/)).toBeVisible({ timeout: 30_000 });
      await a.getByLabel("Title").fill(title);
      await a.getByRole("button", { name: "Save and start coloring" }).click();
      await a.waitForURL(/\/coloring\/[0-9a-f-]{36}$/, { timeout: 45_000 });
      path = new URL(a.url()).pathname;
      await b.goto("/en/coloring");
      await b.getByText(title).click();
      await expect(b.locator("[data-coloring-screen]")).toBeVisible();
      await a.getByRole("button", { name: "More", exact: true }).click();
      await expect(a.getByRole("button", { name: /^Stop sharing with/ })).toBeVisible();
      await a.keyboard.press("Escape");

      // The next photo starts from nothing, without a reload.
      await a.getByRole("link", { name: "Back", exact: true }).click();
      await a.getByRole("button", { name: "New", exact: true }).click();
      await a.getByRole("dialog").getByRole("link", { name: /^From a photo/ }).click();
      await a.waitForURL(/\/coloring\/create$/);
      await expect(a.getByRole("button", { name: /^Choose a photo One clear/ }).filter({ visible: true })).toBeVisible();
      await expect(a.getByLabel("Title").filter({ visible: true })).toHaveCount(0);
    } finally {
      if (path) await remove(a, path);
      await Promise.all([a.context().close(), b.context().close()]);
    }
  });

  test("cancelling a save that already went through removes the page and its photo", async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await signIn(browser, "a");
    const title = `Cancelled ${Date.now()}`;
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    let saved = () => {};
    const stored = new Promise<void>((resolve) => (saved = resolve));
    try {
      await page.goto("/en/coloring/create");
      await choosePhoto(page);
      await page.getByRole("button", { name: "Turn it into a page" }).click();
      await expect(page.getByText(/\d+ areas · \d+ colors/)).toBeVisible({ timeout: 30_000 });
      await page.getByLabel("Title").fill(title);
      await page.getByRole("checkbox", { name: /^Share it with/ }).uncheck();

      // The server stores the page; its answer waits until Cancel is pressed.
      let first = true;
      await page.route("**/coloring/create", async (route) => {
        if (route.request().method() !== "POST" || !first) return route.fallback();
        first = false;
        const response = await route.fetch();
        saved();
        await held;
        await route.fulfill({ response });
      });
      await page.getByRole("button", { name: "Save and start coloring" }).click();
      await stored;
      const other = await page.context().newPage();
      await other.goto("/en/coloring");
      await expect(other.getByText(title)).toBeVisible();

      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      answer();
      await expect(page.getByRole("button", { name: /^Choose a photo One clear/ })).toBeVisible({ timeout: 20_000 });
      await other.reload();
      await expect(other.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(other.getByText(title)).toHaveCount(0);
    } finally {
      answer();
      // Whatever failed above, leave nothing behind.
      await page.goto("/en/coloring");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const left = page.getByRole("link", { name: title });
      if (await left.count()) await remove(page, (await left.first().getAttribute("href"))!);
      await page.context().close();
    }
  });

  test("New offers a photo or an illustration, which is shared from the start; only finished ones move", async ({ browser }) => {
    test.setTimeout(150_000);
    const [a, b] = await Promise.all([signIn(browser, "a"), signIn(browser, "b")]);
    const title = "Autumn finds";
    let path = "";
    try {
      await a.goto("/en/coloring");
      const tile = a.getByRole("button", { name: "New", exact: true });
      await expect(tile).toBeVisible();
      await expect(a.getByRole("navigation", { name: "Coloring book" }).getByRole("link")).toHaveText(["In progress", "Finished"]);
      expect(await card(a, title).count(), "left over from an earlier run").toBe(0);

      // From a photo, and back: the choice is closed again.
      await tile.click();
      await a.getByRole("dialog").getByRole("link", { name: /^From a photo/ }).click();
      await a.waitForURL(/\/coloring\/create$/);
      await a.getByRole("link", { name: "Coloring", exact: true }).filter({ visible: true }).first().click();
      await a.waitForURL(/\/coloring$/);
      await expect(a.getByRole("dialog")).toHaveCount(0);

      await tile.click();
      await a.getByRole("dialog").getByRole("button", { name: /^Autumn finds/ }).click();
      await a.waitForURL(/\/coloring\/[0-9a-f-]{36}$/, { timeout: 30_000 });
      path = new URL(a.url()).pathname;
      await fill(a, 2);
      await a.waitForTimeout(2500);

      // Shared without asking: the partner has it, and picking it from New opens the same one.
      await b.goto("/en/coloring");
      await expect(card(b, title)).toContainText("% colored");
      await b.getByRole("button", { name: "New", exact: true }).click();
      await b.getByRole("dialog").getByRole("button", { name: /^Autumn finds/ }).click();
      await b.waitForURL((url) => url.pathname === path);

      // Back in the book: the placeholder and a picture are the same size.
      await a.getByRole("link", { name: "Back", exact: true }).click();
      await a.waitForURL(/\/coloring$/);
      await expect(card(a, title)).toContainText("% colored");
      const [placeholder, picture] = [await tile.boundingBox(), await card(a, title).locator("img").boundingBox()];
      expect(Math.abs(placeholder!.width - picture!.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(placeholder!.height - picture!.height)).toBeLessThanOrEqual(1);
      await a.getByRole("link", { name: "Finished", exact: true }).click();
      await a.waitForURL(/\/coloring\/finished$/);
      await expect(a.getByRole("link", { name: "Finished", exact: true }).filter({ visible: true })).toHaveAttribute("aria-current", "page");
      await expect(card(a, title)).toHaveCount(0);

      // Opened again without a reload: still there, and still saving. Then finished: it moves.
      await a.getByRole("link", { name: "In progress", exact: true }).filter({ visible: true }).click();
      await card(a, title).click();
      const screen = a.locator("[data-coloring-screen]").filter({ visible: true });
      await expect(screen).toHaveCount(1);
      expect(await filledCount(a)).toBeGreaterThan(0);
      await fill(a, await a.locator("[data-area]").count());
      await expect(a.getByRole("heading", { name: "Finished", exact: true })).toBeVisible();
      await a.waitForTimeout(2500);
      await a.getByRole("link", { name: "Back", exact: true }).click();
      await a.waitForURL(/\/coloring\/finished$/);
      await expect(card(a, title)).toBeVisible();
      await a.goto("/en/coloring");
      await expect(a.getByRole("button", { name: "New", exact: true })).toBeVisible();
      await expect(card(a, title)).toHaveCount(0);
    } finally {
      if (path) await remove(a, path);
      await Promise.all([a.context().close(), b.context().close()]);
    }
  });

  test("in French at 320 px: the choice fits, and the old address still arrives", async ({ browser }) => {
    const page = await signIn(browser, "b");
    try {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto("/fr/coloring/creations");
      await page.waitForURL(/\/fr\/coloring$/);
      await page.getByRole("button", { name: "Nouveau", exact: true }).click();
      await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(15);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      expect(await page.getByRole("dialog").evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)).toBeLessThanOrEqual(0);
    } finally {
      await page.context().close();
    }
  });
});
