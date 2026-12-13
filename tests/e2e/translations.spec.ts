import { expect, test } from "@playwright/test";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { sourceFingerprint } from "../../src/lib/translation/fingerprint";
import { readTranslation } from "../../src/lib/translation/validate";
import { credentials, signedOut } from "./credentials";

/**
 * Interface language and content translations. The lifecycle rules run
 * without a browser or the translation provider; nothing here calls Claude
 * or writes data.
 */

test.describe("stored translations", () => {
  test("the fingerprint depends on every field and their order", () => {
    expect(sourceFingerprint(["a", "b"])).toBe(sourceFingerprint(["a", "b"]));
    expect(sourceFingerprint(["a", "b"])).not.toBe(sourceFingerprint(["b", "a"]));
    expect(sourceFingerprint(["a", null])).not.toBe(sourceFingerprint(["a", ""]));
    expect(sourceFingerprint(["x"])).toMatch(/^[0-9a-f]{64}$/);
  });
});

test.describe("checking the provider's answer", () => {
  const fields = { title: "Our first walk", caption: null as string | null };

  test("a well-formed translation is accepted and trimmed", () => {
    expect(
      readTranslation({ source_locale: "en", translation: { title: " Notre première balade " } }, fields, "fr"),
    ).toEqual({
      sourceLocale: "en",
      fields: { title: "Notre première balade", caption: null },
    });
  });

  test("detection only returns the language", () => {
    expect(readTranslation({ source_locale: "fr" }, fields, null)).toEqual({ sourceLocale: "fr", fields: null });
  });

  test("failed or malformed answers fall back to the original", () => {
    for (const output of [
      null,
      "Notre première balade",
      { source_locale: "de", translation: { title: "Unser erster Spaziergang" } },
      { source_locale: "en" },
      { source_locale: "en", translation: {} },
      { source_locale: "en", translation: { title: "   " } },
      { source_locale: "en", translation: { title: 42 } },
      { source_locale: "en", translation: { title: "x".repeat(500) } },
    ]) {
      expect(readTranslation(output, fields, "fr"), JSON.stringify(output)).toBeNull();
    }
  });
});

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
