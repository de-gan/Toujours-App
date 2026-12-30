import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test as setup } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { AUTH_STATE } from "../../playwright.config";
import { WELCOME_KEY } from "../../src/features/welcome/constants";
import { credentials, worldCredentials } from "./credentials";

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

/**
 * The welcome letter opens over every page until a person has closed it, which
 * would hide the world from its tests. It is marked as read for the world test
 * couple only, as each of them and under RLS. The real couple's accounts are
 * never touched: each of them should still get their letter.
 */
setup("the world test couple has read the welcome letter", async () => {
  setup.skip(!worldCredentials, "needs the world test couple in .env.local");
  for (const account of [worldCredentials!.a, worldCredentials!.b]) {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signIn = await supabase.auth.signInWithPassword(account);
    expect(signIn.error?.code).toBeUndefined();
    const id = signIn.data.user!.id;

    const read = await supabase.from("user_preferences").select("display_preferences").eq("user_id", id).single();
    expect(read.error?.code).toBeUndefined();
    const preferences = (read.data!.display_preferences ?? {}) as Record<string, unknown>;
    if (!preferences[WELCOME_KEY]) {
      const saved = await supabase
        .from("user_preferences")
        .update({ display_preferences: { ...preferences, [WELCOME_KEY]: new Date().toISOString() } })
        .eq("user_id", id)
        .select("user_id")
        .single();
      expect(saved.error?.code).toBeUndefined();
    }
    await supabase.auth.signOut({ scope: "local" });
  }
});
