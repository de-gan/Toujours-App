import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signedOut, worldCredentials } from "./credentials";

/**
 * Life in the house, on the world test couple's own space (never a real
 * couple's): notes on the board between the two partners, live; the
 * server refusing what the page never sends; and music that never starts
 * by itself. Every rule is covered in a rolled-back transaction by
 * supabase/tests/world/08_house_life.sql; what the couple hasn't grown or
 * placed yet is skipped.
 */

test.describe.configure({ mode: "serial" });

type Account = { email: string; password: string };
type State = {
  house: {
    furnishings: { id: string; type: string; room: string | null }[];
    notes: { id: string; by: string; body: string }[];
  };
};

async function signIn(browser: Browser, account: Account): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  return page;
}

async function client(account: Account) {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
  expect((await c.auth.signInWithPassword(account)).error).toBeNull();
  return c;
}

const board = (page: Page) => page.getByRole("button", { name: /^Notes board/ });

test("a note pinned by one partner appears for the other; its author edits and takes it down", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  const api = await client(worldCredentials!.a);
  const state = (await api.rpc("world_state")).data as State;
  test.skip(!state.house.furnishings.some((f) => f.type === "board-notes" && f.room), "the board isn't up yet");
  // Room for one more of A's notes.
  const me = (await api.auth.getUser()).data.user!.id;
  const mine = state.house.notes.filter((n) => n.by === me);
  if (mine.length >= 6) await api.rpc("house_note_remove", { p_id: mine[mine.length - 1]!.id });

  const a = await signIn(browser, worldCredentials!.a);
  const b = await signIn(browser, worldCredentials!.b);
  await a.goto("/en/world/house/living");
  await b.goto("/en/world/house/living");

  const words = `See you by the fire ${Date.now() % 100000}`;
  await board(a).click({ force: true });
  await a.getByRole("button", { name: "Leave a note" }).click();
  await a.getByRole("textbox", { name: "Leave a note" }).fill(words);
  await a.getByRole("button", { name: "Pin it" }).click();
  await expect(a.getByRole("dialog").getByText(words)).toBeVisible();

  // Live on the other screen, without a reload.
  await board(b).click({ force: true });
  await expect(b.getByRole("dialog").getByText(words)).toBeVisible({ timeout: 15_000 });
  const card = b.getByRole("dialog").getByRole("listitem").filter({ hasText: words });
  await expect(card.getByRole("button", { name: "Edit your note" })).toHaveCount(0);

  // The author edits it...
  const card2 = a.getByRole("dialog").getByRole("listitem").filter({ hasText: words });
  await card2.getByRole("button", { name: "Edit your note" }).click();
  await a.getByRole("textbox", { name: "Leave a note" }).fill(`${words}!`);
  await a.getByRole("button", { name: "Save" }).click();
  await expect(b.getByRole("dialog").getByText(`${words}!`)).toBeVisible({ timeout: 15_000 });

  // ...and takes it down.
  const edited = a.getByRole("dialog").getByRole("listitem").filter({ hasText: `${words}!` });
  await edited.getByRole("button", { name: "Take your note down" }).click();
  await edited.getByRole("button", { name: "Take it down" }).click();
  await expect(a.getByRole("dialog").getByText(`${words}!`)).toHaveCount(0);
  await expect(b.getByRole("dialog").getByText(`${words}!`)).toHaveCount(0, { timeout: 15_000 });

  await a.context().close();
  await b.context().close();
});

test("the server refuses what the page never sends", async ({}, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  const a = await client(worldCredentials!.a);
  const b = await client(worldCredentials!.b);
  const state = (await a.rpc("world_state")).data as State;

  // Too long, or empty.
  expect((await a.rpc("house_note_write", { p_id: null as unknown as string, p_body: "x".repeat(141) })).error?.message).toContain("invalid_input");
  expect((await a.rpc("house_note_write", { p_id: null as unknown as string, p_body: "   " })).error?.message).toContain("invalid_input");
  // A partner's note can't be edited or taken down by the other.
  const any = state.house.notes[0];
  if (any) {
    const other = any.by === (await a.auth.getUser()).data.user!.id ? b : a;
    expect((await other.rpc("house_note_remove", { p_id: any.id })).error?.message).toContain("not_found");
  }
  // An action a piece doesn't have, a value it can't take, a room fixture that doesn't exist.
  const piece = state.house.furnishings[0];
  if (piece) expect((await a.rpc("house_use", { p_piece: piece.id, p_key: "warp", p_value: true })).error?.message).toContain("invalid_input");
  expect((await a.rpc("house_set", { p_room: "living", p_key: "mood", p_value: "disco" })).error?.message).toContain("invalid_input");
  expect((await a.rpc("house_set", { p_room: "attic", p_key: "window", p_value: true })).error?.message).toContain("not_found");
  // Flowers nobody grew.
  const vase = state.house.furnishings.find((f) => f.type.startsWith("vase") && f.room);
  if (vase) expect((await a.rpc("house_flowers", { p_piece: vase.id, p_stems: ["rose-blue"] })).error?.message).toMatch(/locked|not_eligible/);
});

test("music never starts by itself", async ({ browser }, testInfo) => {
  test.skip(!worldCredentials, "needs the world test couple in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared world");
  const page = await signIn(browser, worldCredentials!.a);
  await page.addInitScript(() => {
    const W = window as unknown as { __audio: number; AudioContext: typeof AudioContext };
    W.__audio = 0;
    const Real = W.AudioContext;
    W.AudioContext = class extends Real {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        W.__audio += 1;
      }
    } as typeof AudioContext;
  });
  for (const room of ["living", "kitchen", "bedroom"]) {
    await page.goto(`/en/world/house/${room}`);
    await page.waitForTimeout(800);
  }
  expect(await page.evaluate(() => (window as unknown as { __audio: number }).__audio)).toBe(0);
  await page.context().close();
});
