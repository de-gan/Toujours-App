import { expect, test } from "@playwright/test";
import { NOTIFICATION_KEYS, THEME_COOKIE, THEMES } from "../../src/features/settings/constants";
import {
  deleteAccountSchema,
  displayNameSchema,
  notificationsSchema,
  passwordChangeSchema,
  spaceSettingsSchema,
} from "../../src/features/settings/schemas";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/**
 * Settings. Input rules run without a browser. Who may change what (one's
 * own preferences only; the space's settings owner-only; protected columns
 * never) and what leaving deletes are enforced in the database and covered
 * by the rolled-back test in docs/PROPOSED_MIGRATIONS.md (M-28).
 * Nothing here saves a setting or deletes anything.
 */

const paths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) => paths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

const code = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? null : result.error?.issues[0]?.message;

test.describe("input", () => {
  test("the space's settings: a name, a past day or none, km or miles, a real time zone", () => {
    const schema = spaceSettingsSchema("2026-12-12");
    const ok = { name: "Nous", togetherSince: "2020-05-01", distanceUnit: "km", dayTimeZone: "America/New_York" };
    expect(schema.safeParse(ok).success).toBe(true);
    expect(schema.safeParse({ ...ok, togetherSince: null }).success).toBe(true);
    expect(code(schema.safeParse({ ...ok, name: "   " }))).toBe("nameRequired");
    expect(code(schema.safeParse({ ...ok, name: "x".repeat(61) }))).toBe("nameTooLong");
    expect(code(schema.safeParse({ ...ok, togetherSince: "2027-01-01" }))).toBe("badDate");
    expect(code(schema.safeParse({ ...ok, togetherSince: "2021-02-30" }))).toBe("badDate");
    expect(schema.safeParse({ ...ok, distanceUnit: "ft" }).success).toBe(false);
    expect(code(schema.safeParse({ ...ok, dayTimeZone: "Mars/Olympus" }))).toBe("badTimeZone");
  });

  test("a new password is long enough, typed twice and different", () => {
    const ok = { current: "old secret", next: "new secret!", confirm: "new secret!" };
    expect(passwordChangeSchema.safeParse(ok).success).toBe(true);
    expect(code(passwordChangeSchema.safeParse({ ...ok, current: "" }))).toBe("currentRequired");
    expect(code(passwordChangeSchema.safeParse({ ...ok, next: "short", confirm: "short" }))).toBe("passwordTooShort");
    expect(code(passwordChangeSchema.safeParse({ ...ok, confirm: "new secret?" }))).toBe("passwordsDiffer");
    expect(code(passwordChangeSchema.safeParse({ ...ok, next: "old secret", confirm: "old secret" }))).toBe(
      "passwordUnchanged",
    );
  });

  test("names, notification choices and the leaving form are checked", () => {
    expect(displayNameSchema.safeParse("  Camille  ").data).toBe("Camille");
    expect(code(displayNameSchema.safeParse("x".repeat(61)))).toBe("nameTooLong");
    const all = Object.fromEntries(NOTIFICATION_KEYS.map((key) => [key, true]));
    expect(notificationsSchema.safeParse(all).success).toBe(true);
    expect(notificationsSchema.safeParse({ ...all, letters: "yes" }).success).toBe(false);
    expect(notificationsSchema.safeParse({ letters: true }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ password: "", deleteContent: false }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ password: "x", deleteContent: "yes" }).success).toBe(false);
  });
});

test.describe("labels", () => {
  test("English and French cover the same Settings strings", () => {
    expect(paths(fr.settings).sort()).toEqual(paths(en.settings).sort());
    for (const theme of THEMES) expect(en.settings.appearance.options[theme].label).toBeTruthy();
    for (const key of NOTIFICATION_KEYS) expect(fr.settings.notifications.options[key].label).toBeTruthy();
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("Settings requires a session", async ({ page }) => {
    await page.goto("/en/settings");
    await expect(page).toHaveURL(/\/en\/sign-in\?next=/);
  });

  test("the theme saved on this device is applied as the page loads", async ({ page, context, baseURL }) => {
    await page.goto("/en/sign-in");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    await context.addCookies([{ name: THEME_COOKIE, value: "dark", url: baseURL! }]);
    await page.goto("/en/sign-in");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("the theme stays when the language changes, without script warnings", async ({ page, context, baseURL }) => {
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("script tag")) warnings.push(message.text());
    });
    await context.addCookies([{ name: THEME_COOKIE, value: "dark", url: baseURL! }]);
    await page.goto("/en/sign-in");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    // The language switch rebuilds the [lang] layout in the browser.
    await page.locator('a[hreflang="fr"]:visible').first().click();
    await expect(page).toHaveURL(/\/fr\/sign-in/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(warnings).toEqual([]);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("every group is there, with the current choices", async ({ page }) => {
    await page.goto("/en/settings");
    for (const name of Object.values(en.settings.sections)) {
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    await expect(page.getByLabel(en.settings.account.name)).toBeVisible();
    await expect(page.getByText(credentials!.email, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("group", { name: en.settings.appearance.legend }).getByRole("radio", { checked: true }),
    ).toHaveCount(1);
    await expect(page.getByRole("checkbox")).toHaveCount(NOTIFICATION_KEYS.length);
    await expect(page.getByRole("button", { name: en.auth.signOut })).toBeVisible();
  });

  test("the owner can edit the space's settings; the partner would only read them", async ({ page }) => {
    await page.goto("/en/settings");
    const space = page.getByRole("region", { name: en.settings.sections.space });
    const editable = space.getByLabel(en.settings.space.name);
    const readOnly = space.getByText(en.settings.space.ownerOnly);
    await expect(editable.or(readOnly)).toBeVisible();
    // Where the shared day starts and ends: a field for the owner, a line for the partner.
    await expect(space.getByText(en.settings.space.dayZone, { exact: true }).first()).toBeVisible();
  });

  test("leaving explains what goes and asks for the password", async ({ page }) => {
    await page.goto("/en/settings");
    await page.getByRole("button", { name: en.settings.leave.start }).click();
    const dialog = page.getByRole("dialog", { name: en.settings.leave.title });
    await expect(dialog.getByText(en.settings.leave.always)).toBeVisible();
    const confirm = dialog.getByRole("button", { name: en.settings.leave.confirm });
    await expect(confirm).toBeDisabled();
    // A wrong password is refused on the server; nothing is deleted.
    await dialog.getByLabel(en.settings.leave.password).fill("not the password");
    await confirm.click();
    await expect(dialog.getByText(en.settings.errors.wrongPassword)).toBeVisible();
    await dialog.getByRole("button", { name: en.settings.cancel }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/en\/settings$/);
  });
});
