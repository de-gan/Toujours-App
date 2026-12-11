import { expect, test } from "@playwright/test";
import { memoryText, needsTranslation } from "../../src/features/memories/client/format";
import { currentTranslations, memoryFingerprint } from "../../src/features/memories/server/translation-state";
import type { MemoryView } from "../../src/features/memories/types";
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

type Text = Pick<MemoryView, "title" | "caption" | "sourceLocale" | "translations">;

const englishOriginal: Text = {
  title: "Our first walk in Lyon",
  caption: "You laughed at the pigeons, Camille.",
  sourceLocale: "en",
  translations: {},
};

const withFrench: Text = {
  ...englishOriginal,
  translations: {
    fr: { title: "Notre première balade à Lyon", caption: "Tu as ri des pigeons, Camille.", machine: true },
  },
};

test.describe("which text a reader sees", () => {
  test("an English reader sees the English original", () => {
    expect(memoryText(withFrench, "en")).toMatchObject({
      title: englishOriginal.title,
      lang: "en",
      translatedFrom: null,
    });
    expect(needsTranslation(withFrench, "en")).toBe(false);
  });

  test("a French reader sees the stored translation, marked as translated", () => {
    expect(memoryText(withFrench, "fr")).toMatchObject({
      title: "Notre première balade à Lyon",
      caption: "Tu as ri des pigeons, Camille.",
      lang: "fr",
      translatedFrom: "en",
      machine: true,
    });
    expect(needsTranslation(withFrench, "fr")).toBe(false);
  });

  test("the original stays one tap away", () => {
    expect(memoryText(withFrench, "fr", true)).toMatchObject({ title: englishOriginal.title, translatedFrom: null });
  });

  test("mixed-language partners: each reads their own language from the same memory", () => {
    const shown = (["en", "fr"] as const).map((locale) => memoryText(withFrench, locale).title);
    expect(shown).toEqual([englishOriginal.title, "Notre première balade à Lyon"]);
  });

  test("a missing translation shows the original and asks for one", () => {
    expect(memoryText(englishOriginal, "fr")).toMatchObject({
      title: englishOriginal.title,
      translatedFrom: null,
      lang: "en",
    });
    expect(needsTranslation(englishOriginal, "fr")).toBe(true);
  });

  test("an undetected original in the reader's language asks once, then shows unmarked text", () => {
    const unknown: Text = { ...englishOriginal, sourceLocale: null };
    expect(needsTranslation(unknown, "en")).toBe(true);
    const same: Text = {
      ...unknown,
      translations: { en: { title: unknown.title, caption: unknown.caption, machine: true } },
    };
    expect(memoryText(same, "en")).toMatchObject({ title: unknown.title, translatedFrom: null, lang: "en" });
  });

  test("memories without text never ask for a translation", () => {
    expect(needsTranslation({ title: null, caption: null, sourceLocale: null, translations: {} }, "fr")).toBe(false);
  });
});

test.describe("stored translations", () => {
  const row = (locale: string, original: { title: string | null; caption: string | null }) => ({
    locale,
    title: "Notre première balade à Lyon",
    caption: "Tu as ri des pigeons, Camille.",
    origin: "machine",
    source_hash: memoryFingerprint(original),
  });

  test("a stored translation of the current original is reused", () => {
    const current = currentTranslations(englishOriginal, [row("fr", englishOriginal)]);
    expect(current.fr?.title).toBe("Notre première balade à Lyon");
  });

  test("editing the original makes the old translation stale", () => {
    const edited = { ...englishOriginal, caption: "You laughed at the pigeons, Camille. Then it rained." };
    expect(currentTranslations(edited, [row("fr", englishOriginal)])).toEqual({});
  });

  test("unknown locales are ignored", () => {
    expect(currentTranslations(englishOriginal, [row("de", englishOriginal)])).toEqual({});
  });

  test("author-written translations are told apart from machine ones", () => {
    const authored = { ...row("fr", englishOriginal), origin: "author" };
    expect(currentTranslations(englishOriginal, [authored]).fr?.machine).toBe(false);
  });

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
