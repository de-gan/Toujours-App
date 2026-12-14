/**
 * Helpers for the Home mood card, shared by home.spec and integration.spec
 * (kept out of a spec so importing them registers no tests).
 */
import { expect, type Page } from "@playwright/test";
import en from "../../src/i18n/dictionaries/en";

/** Your half of the mood card: "Share your mood", or "Change your mood (now: …)". */
export const myMood = (page: Page) =>
  page
    .getByRole("region", { name: en.home.moods.title })
    .getByRole("button", { name: /^(Share your mood|Change your mood \(now: .+\))$/ });

/** Records a mood from Home: opens your half, picks it, adds a note, shares. */
export async function shareMood(page: Page, mood: string, note: string) {
  await myMood(page).click();
  const dialog = page.getByRole("dialog", { name: en.together.checkIn.quickTitle });
  await expect(dialog).toBeVisible();
  // The quick check-in leaves "what would help" to Together.
  await expect(dialog.getByText(en.together.checkIn.needsLegend)).toHaveCount(0);
  await dialog.getByRole("radio", { name: mood }).click();
  await dialog.getByLabel(en.together.checkIn.noteLabel).fill(note);
  await dialog.getByRole("button", { name: en.together.checkIn.save }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

/** Deletes the check-in with this note from the history (each deletes their own). */
export async function deleteCheckIn(page: Page, note: string) {
  await page.goto("/en/together/check-ins");
  const entry = page.getByRole("listitem").filter({ hasText: note });
  await entry.first().waitFor({ timeout: 10_000 }).catch(() => undefined);
  if (!(await entry.count())) return;
  await entry.getByRole("button", { name: en.together.checkIn.deleteLabel }).click();
  await page.getByRole("dialog").getByRole("button", { name: en.together.checkIn.deleteConfirm }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(entry).toHaveCount(0);
}

/** A mood other than the one showing, so the change is visible. */
export async function anotherMood(page: Page) {
  const name = (await myMood(page).getAttribute("aria-label")) ?? "";
  return name.includes(en.together.moods.labels.calm) ? en.together.moods.labels.tired : en.together.moods.labels.calm;
}
