import { expect, test, type Browser, type Page } from "@playwright/test";
import { credentials, partnerCredentials, signedOut } from "./credentials";

/**
 * The note jars, with both partners signed in at once: A leaves notes in B's
 * jar, B's jar fills live, B takes them out (new ones first), the found
 * state survives a reload and shows on A's side, and B never sees a note
 * before finding it. Writes to the real space, so it removes its notes even
 * when a step fails. It won't run if B already has unread notes, so it never
 * opens a real one.
 */

test.describe.configure({ mode: "serial" });

test("signed out, the notes archive asks to sign in", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/en/letters/notes");
  await expect(page).toHaveURL(/\/en\/sign-in/);
});

async function signIn(browser: Browser, account: { email: string; password: string }): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  await page.goto("/en/letters");
  await expect(page.getByRole("heading", { name: "The jars" })).toBeVisible();
  return page;
}

const myJar = (page: Page) => page.getByRole("button", { name: /^Open your jar and take a note/ });
const waiting = async (page: Page) => {
  const label = (await myJar(page).getAttribute("aria-label")) ?? "";
  return Number(/(\d+) new notes? waiting/.exec(label)?.[1] ?? 0);
};

async function leaveNote(page: Page, title: string, body: string) {
  await page.getByRole("button", { name: "Leave a note" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Your note").fill(body);
  await dialog.getByRole("button", { name: "Fold it into the jar" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/^Folded into .+’s jar\.$/).last()).toBeVisible();
}

async function drawOne(page: Page): Promise<string> {
  await myJar(page).click();
  const reader = page.getByRole("dialog");
  await expect(reader).toBeVisible({ timeout: 10_000 });
  const title = (await reader.getByRole("heading").first().textContent())?.trim() ?? "";
  await reader.getByRole("button", { name: "Fold it back" }).click();
  await expect(reader).toBeHidden();
  return title;
}

test("both partners use the jars, live and under RLS", async ({ browser }, testInfo) => {
  test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
  test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared space");
  test.setTimeout(150_000);

  const a = await signIn(browser, credentials!);
  const b = await signIn(browser, partnerCredentials!);
  const before = await waiting(b);
  test.skip(before > 0, "B has real unread notes; drawing would open them");

  const stamp = Date.now();
  const titles = [`Jar check one ${stamp}`, `Jar check two ${stamp}`];

  try {
    // A leaves two notes; B's jar fills without a reload.
    await leaveNote(a, titles[0], "A first line.\n\nAnd a second paragraph.");
    await leaveNote(a, titles[1], "Short.");
    await expect.poll(() => waiting(b), { timeout: 15_000 }).toBe(2);
    await expect(b.getByText("A new note just landed in your jar.").first()).toBeVisible();

    // Unopened, they're invisible to B anywhere else.
    await b.goto("/en/letters/notes");
    await expect(b.getByRole("heading", { name: "Notes" })).toBeVisible();
    await expect(b.getByText(String(stamp))).toHaveCount(0);
    expect(await b.content()).not.toContain(String(stamp));
    await b.goto("/en/letters");

    // B takes both out: the two new ones come first, one each.
    const first = await drawOne(b);
    const second = await drawOne(b);
    expect(titles).toContain(first);
    expect(titles).toContain(second);
    expect(first).not.toBe(second);

    // Found survives a reload; they stay in the jar to read again.
    await b.reload();
    await expect(myJar(b)).toHaveAttribute("aria-label", /all found|already found/);
    await b.goto("/en/letters/notes");
    for (const title of titles) await expect(b.getByText(title)).toBeVisible();
    await b.goto("/en/letters");
    // Any found note can come out again, B's earlier ones included.
    expect(await drawOne(b)).not.toBe("");

    // A sees them found, live, then in the archive with the date.
    await expect(a.getByText(/All found/)).toBeVisible({ timeout: 15_000 });
    await a.goto("/en/letters/notes?view=left");
    for (const title of titles) {
      const card = a.getByRole("listitem").filter({ hasText: title });
      await expect(card.getByText(/^Found /)).toBeVisible();
      // Found notes can't be changed any more, only taken out.
      await expect(card.getByRole("button", { name: "Change" })).toHaveCount(0);
    }
  } finally {
    await a.goto("/en/letters/notes?view=left");
    // count() doesn't wait: let the archive stream in before looking.
    await expect(a.getByRole("link", { name: /^Left/ })).toHaveAttribute("aria-current", "page");
    for (const title of titles) {
      const card = a.getByRole("listitem").filter({ hasText: title });
      if (!(await card.count())) continue;
      await card.getByRole("button", { name: "Take it out" }).click();
      await a.getByRole("dialog").getByRole("button", { name: "Take it out" }).click();
      // The page is aria-hidden until the dialog has finished closing.
      await expect(a.getByRole("dialog")).toBeHidden();
      await expect(card).toHaveCount(0);
    }
    await a.context().close();
    await b.context().close();
  }
});

test("one browser, two tabs: a tab follows whoever signed in last", async ({ browser }, testInfo) => {
  test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
  test.skip(testInfo.project.name !== "desktop", "signs both accounts in and out");
  test.setTimeout(90_000);

  // A browser holds one session for all its tabs.
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
  const signInHere = async (page: Page, account: { email: string; password: string }) => {
    await page.goto("/en/sign-in");
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/(en|fr)$/);
  };
  const jarsOf = (page: Page) => page.locator("#jars-title").locator("xpath=ancestor::section[1]").getByText(/^Notes (from|for) /);
  // Tolerates the page reloading under it.
  const subtitles = (page: Page) => jarsOf(page).allTextContents().catch(() => []);

  try {
    const first = await context.newPage();
    await signInHere(first, credentials!);
    await first.goto("/en/letters");
    await expect(jarsOf(first)).toHaveCount(2);
    const before = await subtitles(first);

    // In a second tab of the same browser: sign out, and in as the other partner.
    const second = await context.newPage();
    await second.goto("/en/settings");
    await second.getByRole("button", { name: "Sign out" }).click();
    await expect(second).toHaveURL(/\/en\/sign-in/);
    await signInHere(second, partnerCredentials!);

    // The first tab no longer shows the first partner's jars: it reloads as the second.
    await second.goto("/en/letters");
    await expect(jarsOf(second)).toHaveCount(2);
    const after = await subtitles(second);
    expect(after).not.toEqual(before);
    await expect.poll(() => subtitles(first), { timeout: 15_000 }).toEqual(after);
  } finally {
    await context.close();
  }
});

test("switching accounts without reloading shows the new person's jars", async ({ browser }, testInfo) => {
  test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
  test.skip(testInfo.project.name !== "desktop", "signs both accounts in and out");
  test.setTimeout(120_000);

  // Next keeps earlier pages alive (hidden), so only visible fields count.
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const signInHere = async (account: { email: string; password: string }) => {
    await page.locator("input[type=email]:visible").fill(account.email);
    await page.locator("input[name=password]:visible").fill(account.password);
    await page.locator("button:visible", { hasText: /^Sign in$/ }).click();
    await expect(page).toHaveURL(/\/(en|fr)$/);
  };
  const openLetters = async () => {
    await page.locator("a[href='/en/letters']:visible").first().click();
    await expect(page.locator("#jars-title:visible")).toBeVisible();
  };
  const myJar = () => page.locator("button[aria-label^='Open your jar']:visible");
  const title = `Switch check ${Date.now()}`;

  try {
    await page.goto("/en/sign-in");
    await signInHere(credentials!);
    await openLetters();
    await leaveNote(page, title, "Left before switching accounts.");

    // Sign out and in as the other partner, by clicking only: no page load.
    await page.locator("header a[href='/en/settings']:visible").first().click();
    await page.locator("button:visible", { hasText: /^Sign out$/ }).click();
    await expect(page).toHaveURL(/\/en\/sign-in/);
    await signInHere(partnerCredentials!);
    await openLetters();

    // The note is in this person's own jar, waiting: the page shows the new
    // person's jars, not the ones it held before. (Their partner's jar may
    // hold real notes of theirs, so it isn't checked for emptiness.)
    await expect(myJar()).toHaveAttribute("aria-label", /new notes? waiting/);
  } finally {
    await context.close();
    // Take the note out again, as its author.
    const author = await signIn(browser, credentials!);
    await author.goto("/en/letters/notes?view=left");
    await expect(author.getByRole("link", { name: /^Left/ })).toHaveAttribute("aria-current", "page");
    const card = author.getByRole("listitem").filter({ hasText: title });
    if (await card.count()) {
      await card.getByRole("button", { name: "Take it out" }).click();
      await author.getByRole("dialog").getByRole("button", { name: "Take it out" }).click();
      await expect(author.getByRole("dialog")).toBeHidden();
      await expect(card).toHaveCount(0);
    }
    await author.context().close();
  }
});
