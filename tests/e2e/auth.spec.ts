import { expect, test } from "@playwright/test";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/**
 * Sign-in. These run signed out, so they need no account.
 */
test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("the space redirects to sign-in and remembers where you were going", async ({ page }) => {
    await page.goto("/en/letters");
    await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fletters$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });

  test("Home redirects to a clean sign-in URL", async ({ page }) => {
    await page.goto("/fr");
    await expect(page).toHaveURL(/\/fr\/sign-in$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connexion");
  });

  test("there is no way to sign up", async ({ page }) => {
    await page.goto("/en/sign-in");
    await expect(page.getByRole("link", { name: /sign up|register|create/i })).toHaveCount(0);
    const signUp = await page.request.get("/en/sign-up", { maxRedirects: 0 });
    expect(signUp.status()).toBe(307); // not public: sent to sign-in
  });

  test("empty and malformed fields are explained next to each field", async ({ page }) => {
    await page.goto("/en/sign-in");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Enter your email address.")).toBeVisible();
    await expect(page.getByText("Enter your password.")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel("Email").fill("not-an-email");
    await expect(page.getByText("Enter an email address like name@example.com.")).toBeVisible();
  });

  test("the password can be shown and hidden", async ({ page }) => {
    await page.goto("/en/sign-in");
    const password = page.getByLabel("Password", { exact: true });
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });

  test("wrong credentials are refused without saying which part was wrong", async ({ page }) => {
    await page.goto("/fr/sign-in");
    await page.getByLabel("Adresse e-mail").fill("nobody@example.com");
    await page.getByLabel("Mot de passe", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      /Cette adresse e-mail et ce mot de passe ne correspondent pas|Trop de tentatives/,
    );
    await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveValue("");
    await expect(page).toHaveURL(/\/fr\/sign-in$/);
  });

  test("an outside next= is never followed", async ({ page }) => {
    test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD");
    await page.goto("/en/sign-in?next=//evil.example/en");
    await page.getByLabel("Email").fill(credentials!.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials!.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    // Home, in the account’s own language.
    await expect(page).toHaveURL(/localhost:\d+\/(en|fr)$/);
  });

  test("the sign-in page fits a 375px screen", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, storageState: signedOut });
    const page = await context.newPage();
    await page.goto("/fr/sign-in");
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflows).toBe(false);
    await context.close();
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("sign-in sends a signed-in member home", async ({ page }) => {
    await page.goto("/en/sign-in");
    await expect(page).toHaveURL(/\/en$/);
  });

  test("Settings shows the account and signs out this device", async ({ browser }) => {
    // Its own session, so signing out doesn't end the one other tests share.
    const context = await browser.newContext({ storageState: signedOut });
    const page = await context.newPage();
    await page.goto("/en/sign-in?next=/en/settings");
    await page.getByLabel("Email").fill(credentials!.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials!.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    // Settings, in the account’s own language.
    await expect(page).toHaveURL(/\/(en|fr)\/settings$/);
    await expect(page.getByText(credentials!.email, { exact: true })).toBeVisible();
    // Read the language once the page has settled: a redirect to the account's
    // language may follow the first URL (another test can change it meanwhile).
    const locale = (await page.locator("html").getAttribute("lang")) === "fr" ? "fr" : "en";
    const t = locale === "fr" ? fr : en;
    await page.getByRole("button", { name: t.auth.signOut }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?reason=signed-out$`));
    await expect(page.getByText(t.auth.notices.signedOut)).toBeVisible();
    await page.goto("/en/letters");
    await expect(page).toHaveURL(/\/en\/sign-in\?next=/);
    await context.close();
  });
});
