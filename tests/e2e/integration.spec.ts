import { deflateSync } from "node:zlib";
import { expect, test, type Browser, type Page } from "@playwright/test";
import en from "../../src/i18n/dictionaries/en";
import { credentials, partnerCredentials, signedOut } from "./credentials";

/**
 * Across pages, with both accounts in their own browsers (desktop only, one
 * run at a time on the shared space). Each feature has its own spec; this
 * one checks what they share: Together feeding Home, Home's countdowns and
 * dates agreeing with each other on both screens, and a real photo upload
 * reaching the partner. Every test removes what it creates. Daily
 * Connection answers can't be withdrawn, so they aren't written here.
 */

/** A small valid PNG (solid colour), so an upload goes through the real pipeline. */
function png(size = 64): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([0x71, 0x3d, 0x46]))]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function signIn(browser: Browser, account: { email: string; password: string }): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  return page;
}

/** Opens a page and gives its Realtime channels time to join (Playwright can't see that socket). */
async function open(page: Page, path: string, ready: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: ready }).first()).toBeVisible();
  await page.waitForTimeout(3_000);
}

/** The streamed parts: wait for `text` before counting it, without failing when it's gone. */
const settle = (page: Page, text: string) =>
  page.getByText(text).first().waitFor({ timeout: 10_000 }).catch(() => undefined);

const dialogGone = (page: Page) => expect(page.getByRole("dialog")).toBeHidden({ timeout: 15_000 });

test.describe("across pages, both partners", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared space");
    test.setTimeout(180_000);
  });

  test("a check-in on Together reaches the partner's Home live; the day's activity is the same everywhere", async ({
    browser,
  }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const wish = `a call tonight ${Date.now()}`;
    try {
      await open(a, "/en", en.home.moods.title);
      await open(b, "/en/together", en.together.sections.checkIn);

      // Daily Connection: Home (A) shows the activity Together (B) shows.
      const prompt = (await a.locator("#home-connection-prompt").textContent())?.trim();
      expect(prompt?.length).toBeGreaterThan(5);
      await expect(b.locator("#connection h3:visible").first()).toHaveText(prompt!);

      // B checks in on Together; A's Home shows the mood and the wish without reloading.
      await b.getByRole("button", { name: /^(Check in|Check in again)$/ }).click();
      const sheet = b.getByRole("dialog");
      await sheet.getByRole("radio", { name: en.together.moods.labels.excited }).click();
      await sheet.getByRole("textbox", { name: en.together.checkIn.needs.wouldLike.label }).fill(wish);
      await sheet.getByRole("button", { name: en.together.checkIn.save }).click();
      await dialogGone(b);

      const moods = a.getByRole("region", { name: en.home.moods.title });
      await expect(moods.getByText(en.together.moods.labels.excited)).toBeVisible({ timeout: 15_000 });
      const wishes = a.getByRole("region", { name: en.home.wishes.title });
      await expect(wishes.getByText(wish)).toBeVisible();

      // The card leads to Check In, where the same check-in is in full.
      await wishes.getByRole("link", { name: en.home.wishes.open }).click();
      await expect(a).toHaveURL(/\/en\/together#check-in$/);
      await expect(a.locator("#check-in").getByText(wish)).toBeVisible();
    } finally {
      await b.goto("/en/together/check-ins");
      await settle(b, wish);
      const mine = b.getByRole("listitem").filter({ hasText: wish });
      if (await mine.count()) {
        await mine.getByRole("button", { name: en.together.checkIn.deleteLabel }).click();
        await b.getByRole("dialog").getByRole("button", { name: en.together.checkIn.deleteConfirm }).click();
        await dialogGone(b);
        await expect(mine).toHaveCount(0);
      }
      await a.context().close();
      await b.context().close();
    }
  });

  test("a countdown and a date for the same occasion show once; a change from Home reaches the partner and stays", async ({
    browser,
  }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const stamp = Date.now();
    const title = `Integration birthday ${stamp}`;
    const renamed = `${title}, renamed`;
    const date = `Integration date ${stamp}`;
    const coming = (page: Page) => page.locator("section[aria-labelledby=home-coming]");
    try {
      await open(a, "/en", en.home.coming.title);
      await open(b, "/en", en.home.coming.title);

      // A adds a birthday countdown on Home; it is yearly by default.
      await a
        .getByRole("button", { name: en.countdowns.add })
        .or(a.getByRole("button", { name: en.countdowns.empty.action }))
        .first()
        .click();
      let dialog = a.getByRole("dialog");
      await dialog.getByLabel(en.countdowns.form.title).fill(title);
      await dialog.getByLabel(en.countdowns.form.category).selectOption("birthday");
      await expect(dialog.getByLabel(en.countdowns.form.yearly)).toBeChecked();
      await dialog.getByLabel(en.countdowns.form.date, { exact: true }).fill("2031-05-09");
      await dialog.getByRole("button", { name: en.countdowns.form.save }).click();
      await dialogGone(a);

      // A also adds a date for the same birthday: Coming up keeps one entry, the countdown.
      await coming(a).getByRole("button", { name: en.home.coming.add }).click();
      dialog = a.getByRole("dialog");
      await dialog.getByLabel(en.home.form.type).selectOption("birthday");
      await dialog.getByLabel(en.home.form.title, { exact: true }).fill(date);
      await dialog.getByLabel(en.home.form.date, { exact: true }).fill("2031-05-09");
      await dialog.getByRole("button", { name: en.home.form.save }).click();
      await dialogGone(a);
      await expect(coming(b).getByRole("button", { name: `${en.home.coming.change}: ${title}`, exact: true })).toBeVisible({
        timeout: 15_000,
      });
      await expect(coming(b).getByText(date)).toHaveCount(0);

      // A renames it from its row in Coming up; B's countdown card and row follow, and keep it after a reload.
      await coming(a).getByRole("button", { name: `${en.home.coming.change}: ${title}`, exact: true }).click();
      dialog = a.getByRole("dialog");
      await dialog.getByLabel(en.countdowns.form.title).fill(renamed);
      await dialog.getByRole("button", { name: en.countdowns.form.save }).click();
      await dialogGone(a);
      await expect(b.getByRole("button", { name: `Change “${renamed}”` })).toBeVisible({ timeout: 15_000 });
      await b.reload();
      await expect(coming(b).getByRole("button", { name: `${en.home.coming.change}: ${renamed}` })).toBeVisible();
      await expect(coming(b).getByRole("button", { name: `${en.home.coming.change}: ${title}`, exact: true })).toHaveCount(0);
    } finally {
      // Take out the countdown (from its card) and the date (from Coming up, once the countdown is gone).
      await a.goto("/en");
      await settle(a, en.home.coming.add);
      for (const name of [renamed, title]) {
        const change = a.getByRole("button", { name: `Change “${name}”`, exact: true });
        await settle(a, name);
        if (!(await change.count())) continue;
        await change.click();
        const dialog = a.getByRole("dialog");
        await dialog.getByRole("button", { name: en.countdowns.form.remove }).click();
        await dialog.getByRole("button", { name: en.countdowns.form.confirmRemove }).click();
        await dialogGone(a);
      }
      await a.reload();
      await settle(a, date);
      const row = coming(a).getByRole("button", { name: `${en.home.coming.change}: ${date}` });
      if (await row.count()) {
        await row.click();
        const dialog = a.getByRole("dialog");
        await dialog.getByRole("button", { name: en.home.form.remove }).click();
        await dialog.getByRole("button", { name: en.home.form.confirmRemove }).click();
        await dialogGone(a);
      }
      await a.context().close();
      await b.context().close();
    }
  });

  test("a photo uploaded by one partner reaches the other, and goes with its item", async ({ browser }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const title = `Integration photo ${Date.now()}`;
    const tb = en.together.bucket;
    try {
      await open(a, "/en/together", en.together.sections.bucket);
      await open(b, "/en/together", en.together.sections.bucket);

      await a.getByRole("button", { name: tb.add }).click();
      const dialog = a.getByRole("dialog");
      await dialog.getByLabel(tb.titleLabel).fill(title);
      await dialog.locator("input[type=file]").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png() });
      await expect(dialog.locator("img").first()).toBeVisible();
      await dialog.getByRole("button", { name: tb.save }).click();
      await dialogGone(a);

      // B sees the item with its photo, served through a signed link that actually loads.
      const card = b.getByRole("listitem").filter({ has: b.getByRole("heading", { level: 4, name: title }) });
      await expect(card).toBeVisible({ timeout: 15_000 });
      const image = card.locator("img").first();
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      expect(await image.getAttribute("src")).toContain("token=");
    } finally {
      await a.goto("/en/together");
      await settle(a, title);
      // Every item a run of this test left (an earlier run's cleanup may have failed).
      const change = a.getByRole("button", { name: /^Change “Integration photo \d+”$/ });
      for (let left = await change.count(); left > 0; left--) {
        await change.first().click();
        const dialog = a.getByRole("dialog");
        await dialog.getByRole("button", { name: tb.delete, exact: true }).click();
        await dialog.getByRole("button", { name: tb.removeConfirm, exact: true }).click();
        await dialogGone(a);
        await expect(change).toHaveCount(left - 1);
      }
      await a.context().close();
      await b.context().close();
    }
  });
});
