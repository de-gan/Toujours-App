import { expect, test } from "@playwright/test";
import { ORIGINAL_PATH, derivativePath } from "../../src/features/memories/constants";
import { memoryDetailsSchema } from "../../src/features/memories/schemas";
import { sameFamily, sniffMime } from "../../src/features/memories/sniff";
import en from "../../src/i18n/dictionaries/en";
import { credentials, signedOut } from "./credentials";

/**
 * Memories. The rule checks run without a browser; the page tests need the
 * optional test account. Nothing here uploads or writes data.
 */

const SPACE = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const FILE = "33333333-3333-4333-8333-333333333333";

test.describe("upload rules", () => {
  test("only app-named originals in a member's own folder are accepted", () => {
    expect(ORIGINAL_PATH.exec(`${SPACE}/${USER}/${FILE}.jpg`)?.slice(1, 3)).toEqual([SPACE, USER]);
    for (const bad of [
      `${SPACE}/${USER}/${FILE}.svg`,
      `${SPACE}/${USER}/../${FILE}.jpg`,
      `${SPACE}/${USER}/${FILE}.jpg.thumb.webp`,
      `relationship-media/${SPACE}/${USER}/${FILE}.jpg`,
      `${SPACE}/${USER}/sub/${FILE}.mp4`,
    ]) {
      expect(ORIGINAL_PATH.test(bad), bad).toBe(false);
    }
  });

  test("derivatives sit next to their original, as the Storage policy expects", () => {
    const original = `${SPACE}/${USER}/${FILE}.mov`;
    const poster = derivativePath(original, "poster", "webp");
    expect(poster).toBe(`${original}.poster.webp`);
    // Mirrors public.media_original_path() in 20261209120000_media_derivatives.sql
    expect(poster.replace(/\.(thumb|display|poster)\.(webp|jpg)$/, "")).toBe(original);
  });

  test("file signatures are recognised and compared with the declared type", () => {
    const bytes = (...values: (number | string)[]) =>
      new Uint8Array(values.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])));
    expect(sniffMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffMime(bytes(0x89, "PNG", 0x0d, 0x0a))).toBe("image/png");
    expect(sniffMime(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("image/webp");
    expect(sniffMime(bytes(0, 0, 0, 0x18, "ftypheic"))).toBe("image/heic");
    expect(sniffMime(bytes(0, 0, 0, 0x14, "ftypqt  "))).toBe("video/quicktime");
    expect(sniffMime(bytes(0, 0, 0, 0x20, "ftypisom"))).toBe("video/mp4");
    expect(sniffMime(bytes("<svg xmlns"))).toBeNull();
    expect(sameFamily("video/mp4", "video/quicktime")).toBe(true);
    expect(sameFamily("image/jpeg", "image/png")).toBe(false);
  });

  test("memory details are validated", () => {
    const ok = memoryDetailsSchema.safeParse({ title: "  Lyon ", caption: "", eventDate: "2026-06-21" });
    expect(ok.success && ok.data).toEqual({ title: "Lyon", caption: null, eventDate: "2026-06-21" });
    for (const eventDate of ["2026-02-30", "21/06/2026", "2999-01-01", "1850-01-01"]) {
      expect(memoryDetailsSchema.safeParse({ title: "", caption: "", eventDate }).success, eventDate).toBe(false);
    }
    expect(
      memoryDetailsSchema.safeParse({ title: "x".repeat(121), caption: "", eventDate: "2026-06-21" }).success,
    ).toBe(false);
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("memories pages require a session", async ({ page }) => {
    await page.goto("/en/memories/new");
    await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fmemories%2Fnew$/);
    await page.goto(`/fr/memories/albums/${FILE}`);
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=/);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("Memories shows its sections and the way to add", async ({ page }) => {
    await page.goto("/en/memories");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Memories");
    await expect(page.getByRole("heading", { name: "Albums" })).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("link", { name: /Add (the first memory|memories)/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/en\/memories\/new$/);
    await expect(page.getByText("Photos and drawings up to 25 MB, videos up to 50 MB.")).toBeVisible();
  });

  test("an unsupported file is refused before upload", async ({ page }) => {
    await page.goto("/fr/memories/new");
    // The input exists before React hydrates it: choose again until the page reacts.
    await expect(async () => {
      await page
        .locator('input[type="file"]')
        .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
      await expect(page.getByText("Ce type de fichier n’est pas pris en charge.").first()).toBeVisible({
        timeout: 1000,
      });
    }).toPass();
  });

  test("an album in another space, or that doesn't exist, is not found", async ({ page }) => {
    // The page streams inside a loading boundary, so the status is already 200
    // when it finds nothing; what matters is that nothing is shown.
    await page.goto(`/en/memories/albums/${FILE}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.errors.notFoundTitle);
  });

  test("the new-album dialog validates its title", async ({ page }) => {
    await page.goto("/en/memories");
    await page.getByRole("button", { name: "New album" }).click();
    const dialog = page.getByRole("dialog", { name: "New album" });
    await dialog.getByRole("button", { name: "Create album" }).click();
    await expect(dialog.getByText("Give the album a title.")).toBeVisible();
    await page.keyboard.press("Escape");
  });
});
