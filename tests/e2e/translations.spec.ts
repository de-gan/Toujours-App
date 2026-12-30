import { expect, test } from "./fixtures";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/** The interface in both languages. What people write is never translated. */

test.describe("interface dictionaries", () => {
  const shape = (value: unknown): unknown =>
    typeof value === "object" && value !== null
      ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
      : typeof value;

  test("French has exactly the same strings as English", () => {
    expect(shape(fr)).toEqual(shape(en));
  });
});

test.describe("interface language", () => {
  // The sign-in page; a member would be sent on into the space.
  test.use({ storageState: signedOut });

  test("the English interface is in English", async ({ page }) => {
    await page.goto("/en/sign-in");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("link", { name: en.common.switchTo })).toBeVisible();
  });

  test("the French interface is in French", async ({ page }) => {
    await page.goto("/fr/sign-in");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("link", { name: fr.common.switchTo })).toBeVisible();
  });
});

test.describe("language preference (signed in)", () => {
  test.skip(!credentials, "Set E2E_EMAIL and E2E_PASSWORD to run signed-in tests.");

  test("Settings explains the language is personal and switching keeps the page", async ({ page }) => {
    await page.goto("/en/settings");
    await expect(page.getByText(en.settings.languageHint)).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: en.common.switchTo }).click();
    await expect(page).toHaveURL(/\/fr\/settings$/);
    await expect(page.getByText(fr.settings.languageHint)).toBeVisible();
    // Restore the account's language for other runs.
    await page.getByRole("main").getByRole("link", { name: fr.common.switchTo }).click();
    await expect(page).toHaveURL(/\/en\/settings$/);
  });
});
