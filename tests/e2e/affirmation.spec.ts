import { expect, test, type Browser, type Page } from "@playwright/test";
import { readAffirmationDay } from "../../src/features/affirmation/schemas";
import en from "../../src/i18n/dictionaries/en";
import { credentials, partnerCredentials, signedOut } from "./credentials";

/**
 * The daily affirmation. Reading the database's answer runs without a
 * browser; then both partners, each in their own browser, see the same
 * affirmation, and turning the card on one screen turns it on the other.
 * The test puts the day's own affirmation back when it ends.
 */

const ID = "3f8b1e9a-2c4d-4e6f-8a1b-9c0d2e3f4a5b";
const OTHER = "9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d";

test.describe("reading the day", () => {
  test("the database's answer is read; anything else is ignored", () => {
    const day = readAffirmationDay({
      day: "2027-03-01",
      next_change_at: "2027-03-02T05:00:00+00:00",
      daily: { id: ID, en: "We believe in us.", fr: "Nous croyons en nous." },
      current: { id: OTHER, en: "Rest is part of love too." },
      changed_by: null,
    });
    expect(day?.nextChangeAt).toBe("2027-03-02T05:00:00.000Z");
    expect(day?.current).toEqual({ id: OTHER, en: "Rest is part of love too.", fr: null });
    expect(readAffirmationDay(null)).toBeNull();
    expect(readAffirmationDay({ day: "today" })).toBeNull();
  });
});

test.describe("both partners", () => {
  test.describe.configure({ mode: "serial" });

  async function signIn(browser: Browser, account: { email: string; password: string }): Promise<Page> {
    const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto("/en/sign-in");
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/(en|fr)$/);
    await page.goto("/en");
    await expect(text(page)).toBeVisible();
    return page;
  }

  const text = (page: Page) => page.locator("#home-affirmation-text");
  const back = (page: Page) => page.getByRole("button", { name: en.affirmation.back });

  test("the same affirmation for both, and turning the card turns it for both", async ({ browser }, testInfo) => {
    test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
    test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared space");
    test.setTimeout(90_000);

    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    try {
      // Start from the day's own.
      if (await back(a).count()) {
        await back(a).click();
        await expect(back(a)).toHaveCount(0);
      }
      await expect(a.getByRole("heading", { name: en.affirmation.title })).toBeVisible();
      const daily = (await text(a).textContent()) ?? "";
      await expect(text(b)).toHaveText(daily, { timeout: 15_000 });

      // A turns the card: both see the same new one.
      await a.getByRole("button", { name: en.affirmation.another }).click();
      await expect(text(a)).not.toHaveText(daily);
      const revealed = (await text(a).textContent()) ?? "";
      await expect(text(b)).toHaveText(revealed, { timeout: 15_000 });
      await expect(a.getByText(en.affirmation.turnedByYou)).toBeVisible();
      await expect(b.getByText(/ turned the card$/)).toBeVisible();

      // It stays after a reload.
      await b.reload();
      await expect(text(b)).toHaveText(revealed);

      // B turns it again: never the day's own, never the one just shown.
      await b.getByRole("button", { name: en.affirmation.another }).click();
      await expect(text(b)).not.toHaveText(revealed);
      const third = (await text(b).textContent()) ?? "";
      expect(third).not.toBe(daily);
      await expect(text(a)).toHaveText(third, { timeout: 15_000 });

      // Back to today's, for both.
      await back(a).click();
      await expect(text(a)).toHaveText(daily);
      await expect(text(b)).toHaveText(daily, { timeout: 15_000 });
    } finally {
      if (await back(a).count()) await back(a).click();
      await a.context().close();
      await b.context().close();
    }
  });
});
