import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { credentials, partnerCredentials, signedOut } from "./credentials";

/**
 * Both partners on the Canvas at once, each in their own browser:
 * presence, live drags, saved changes and deletions reach the other without
 * a reload. This writes to the real board, so it removes the note it makes
 * and puts the surface back, even when a step fails.
 */

test.describe.configure({ mode: "serial" });

const SAVED = "All changes saved";

async function signIn(browser: Browser, account: { email: string; password: string }): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  await page.goto("/en/canvas");
  await expect(page.getByRole("toolbar", { name: "Canvas tools" })).toBeVisible();
  return page;
}

const saved = (page: Page) => expect(page.getByRole("status").first()).toHaveAttribute("title", SAVED, { timeout: 15_000 });
const transform = (item: Locator) => item.evaluate((element) => (element as HTMLElement).style.transform);
const surface = (page: Page) => page.locator("[data-board-surface]").getAttribute("data-board-surface");

test("two partners see each other's changes live", async ({ browser }, testInfo) => {
  test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared board");
  test.setTimeout(120_000);

  const a = await signIn(browser, credentials!);
  const b = await signIn(browser, partnerCredentials!);
  const marker = `Together check ${Date.now()}`;
  const noteOn = (page: Page) => page.getByRole("button", { name: `Note: ${marker}` });
  let originalSurface: string | null = null;

  try {
    // Presence: each sees the other arrive.
    await expect(a.getByText(/ is here$/)).toBeVisible({ timeout: 15_000 });
    await expect(b.getByText(/ is here$/)).toBeVisible({ timeout: 15_000 });

    // A pins a note; B gets it without reloading.
    await a.getByRole("button", { name: "Add a note" }).click();
    await a.keyboard.type(marker);
    await a.getByRole("button", { name: "Select and move" }).click();
    await saved(a);
    await expect(noteOn(b)).toBeVisible({ timeout: 10_000 });

    // A's selection shows on B's screen.
    const id = await noteOn(a).getAttribute("data-item-id");
    await noteOn(a).focus();
    await expect(b.locator(`[data-peer-selection="${id}"]`)).toBeAttached({ timeout: 10_000 });

    // B drags it: A sees it move while B is still holding it, then where it lands.
    const startOnA = await transform(noteOn(a));
    const box = (await noteOn(b).boundingBox())!;
    await b.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await b.mouse.down();
    await b.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 30, { steps: 8 });
    await expect.poll(() => transform(noteOn(a)), { timeout: 5_000 }).not.toBe(startOnA);
    await b.mouse.move(box.x + box.width / 2 + 140, box.y + box.height / 2 + 70, { steps: 8 });
    await b.mouse.up();
    await saved(b);
    const endOnB = await transform(noteOn(b));
    await expect.poll(() => transform(noteOn(a)), { timeout: 10_000 }).toBe(endOnB);

    // A changes the surface; B's board changes too.
    await a.getByRole("button", { name: "Canvas surface" }).click();
    const radios = a.getByRole("dialog").getByRole("radio");
    originalSurface = await radios.evaluateAll((all) => all.find((r) => r.getAttribute("aria-checked") === "true")?.textContent?.trim() ?? null);
    const target = originalSurface === "Cream paper" ? "Linen" : "Cream paper";
    const before = await surface(b);
    await a.getByRole("dialog").getByRole("radio", { name: target }).click();
    await saved(a);
    await expect.poll(() => surface(b), { timeout: 10_000 }).not.toBe(before);

    // B deletes the note; it leaves A's board.
    await noteOn(b).focus();
    await b.getByRole("toolbar", { name: "Edit note" }).getByRole("button", { name: "Delete" }).click();
    await saved(b);
    await expect(noteOn(a)).toHaveCount(0, { timeout: 10_000 });
  } finally {
    // Leave the board as it was.
    if ((await noteOn(a).count()) > 0) {
      await noteOn(a).focus();
      await a.getByRole("toolbar", { name: "Edit note" }).getByRole("button", { name: "Delete" }).click();
    }
    if (originalSurface) {
      if ((await a.getByRole("dialog").count()) === 0) await a.getByRole("button", { name: "Canvas surface" }).click();
      await a.getByRole("dialog").getByRole("radio", { name: originalSurface }).click();
    }
    await saved(a).catch(() => {});
    await a.context().close();
    await b.context().close();
  }
});
