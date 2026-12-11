import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test as setup } from "@playwright/test";
import { AUTH_STATE } from "../../playwright.config";
import { credentials } from "./credentials";

setup("sign in as the test member", async ({ page }) => {
  if (!credentials) {
    // Still write a (signed-out) state so the dependent projects can start.
    mkdirSync(dirname(AUTH_STATE), { recursive: true });
    writeFileSync(AUTH_STATE, JSON.stringify({ cookies: [], origins: [] }));
    return;
  }
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Signing in leads to Home in the account’s own language.
  await expect(page).toHaveURL(/\/(en|fr)$/);
  await page.context().storageState({ path: AUTH_STATE });
});
