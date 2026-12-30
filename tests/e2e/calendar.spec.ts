import { expect, test, type Browser, type Locator, type Page } from "./fixtures";
import { addMonths } from "../../src/features/home/calendar";
import en from "../../src/i18n/dictionaries/en";
import { credentials, partnerCredentials, signedOut } from "./credentials";

/**
 * The shared calendar on Home, in the browser. One account: the month,
 * today, moving between months, an empty day offering to add an event, and
 * the layout on phones and desktops. Both accounts (desktop only, one run at
 * a time on the shared space): events added by either, seen by the other
 * without reloading, several on one day, the upcoming order, changed and
 * deleted by the other partner. Every test removes what it creates. The
 * arithmetic (grid, yearly and multi-day events, upcoming) is in
 * home.spec.ts; the database rules are checked against RLS directly.
 */

const tc = en.home.calendar;
const tf = en.home.form;

const calendar = (page: Page) => page.locator("section[aria-labelledby=home-calendar]");
const month = (page: Page) => calendar(page).getByRole("group").first();
const dayPanel = (page: Page) => calendar(page).locator("section[aria-labelledby=calendar-day]");
const cell = (page: Page, day: string) => month(page).locator(`[data-day="${day}"]`);
const dialogGone = (page: Page) => expect(page.getByRole("dialog")).toBeHidden({ timeout: 15_000 });

/** Today where the browser is, as the calendar reads it. */
const browserToday = (page: Page) =>
  page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });

async function openHome(page: Page) {
  await page.goto("/en");
  await expect(month(page)).toBeVisible({ timeout: 20_000 });
}

/** Moves the calendar to `target` ("YYYY-MM") with the arrows. */
async function goToMonth(page: Page, target: string) {
  const today = await browserToday(page);
  let current = today.slice(0, 7);
  while (current < target) {
    await calendar(page).getByRole("button", { name: tc.next }).click();
    current = addMonths(current, 1);
  }
  await expect(cell(page, `${target}-15`)).toBeVisible();
}

test.describe("one account", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("today is marked; months move and come back; an empty day offers a new event on it", async ({ page }) => {
    await openHome(page);
    const today = await browserToday(page);
    const marked = month(page).locator("[aria-current=date]");
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveAttribute("data-day", today);
    await expect(marked).toHaveAttribute("aria-pressed", "true");

    const heading = calendar(page).getByRole("heading", { level: 3 }).first();
    const shown = await heading.textContent();
    await calendar(page).getByRole("button", { name: tc.next }).click();
    await expect(heading).not.toHaveText(shown ?? "");
    // Two months on: next month's grid may still show today, among its first days.
    await calendar(page).getByRole("button", { name: tc.next }).click();
    await expect(month(page).locator("[aria-current=date]")).toHaveCount(0);
    await calendar(page).getByRole("button", { name: tc.previous }).click();
    await calendar(page).getByRole("button", { name: tc.previous }).click();
    await calendar(page).getByRole("button", { name: tc.previous }).click();
    await calendar(page).getByRole("button", { name: tc.today }).click();
    await expect(heading).toHaveText(shown ?? "");
    await expect(month(page).locator("[aria-current=date]")).toHaveAttribute("data-day", today);

    // Far ahead, an empty day: choosing it opens the form on that day. Nothing is saved.
    await goToMonth(page, addMonths(today.slice(0, 7), 3));
    const empty = month(page).getByRole("button", { name: /, nothing planned$/ }).first();
    const day = await empty.getAttribute("data-day");
    await empty.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: tf.addTitle })).toBeVisible();
    await expect(dialog.getByLabel(tf.date, { exact: true })).toHaveValue(day ?? "");
    await dialog.getByRole("button", { name: tf.cancel }).click();
    await dialogGone(page);
    await expect(dayPanel(page).getByText(tc.selectedEmpty)).toBeVisible();

    // The keys move the choice along the grid.
    await cell(page, day ?? "").focus();
    await page.keyboard.press("ArrowRight");
    await expect(month(page).locator("[aria-pressed=true]")).not.toHaveAttribute("data-day", day ?? "");
  });

  test("fits the screen: seven columns, nothing wider than the page", async ({ page }) => {
    await openHome(page);
    // Measure once Home has settled (the widgets rise in, the month settles in).
    await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
    const widths = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, view: window.innerWidth }));
    expect(widths.page).toBeLessThanOrEqual(widths.view);
    const first = await month(page).locator("[data-day]").first().boundingBox();
    const seventh = await month(page).locator("[data-day]").nth(6).boundingBox();
    const eighth = await month(page).locator("[data-day]").nth(7).boundingBox();
    expect(first && seventh && eighth).toBeTruthy();
    // Same row (within the month's 4px settle-in).
    expect(Math.abs(seventh!.y - first!.y)).toBeLessThan(2);
    expect(eighth!.y).toBeGreaterThan(first!.y);
    // Every day is a comfortable target.
    expect(first!.height).toBeGreaterThanOrEqual(44);
  });
});

async function signIn(browser: Browser, account: { email: string; password: string }): Promise<Page> {
  const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  return page;
}

const editButton = (scope: Locator, title: string) =>
  scope.getByRole("button", { name: tc.editLabel.replace("{title}", title), exact: true });

async function deleteFromDay(page: Page, title: string) {
  await editButton(dayPanel(page), title).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: tf.remove }).click();
  await dialog.getByRole("button", { name: tf.confirmRemove }).click();
  await dialogGone(page);
}

test.describe("both partners", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared space");
    test.setTimeout(180_000);
  });

  test("either of you adds, sees, changes and deletes events; several share a day", async ({ browser }) => {
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const stamp = Date.now();
    const dinner = `Calendar dinner ${stamp}`;
    const trip = `Calendar trip ${stamp}`;
    const tripRenamed = `${trip}, renamed`;
    const created = [dinner, trip, tripRenamed];
    let target = "";
    try {
      await openHome(a);
      await openHome(b);
      const today = await browserToday(a);
      target = addMonths(today.slice(0, 7), 1);
      const day = `${target}-15`;

      // A adds a date night with times, a place and a note, from "Add event".
      await dayPanel(a).getByRole("button", { name: /^Add an event on / }).click();
      let dialog = a.getByRole("dialog");
      await dialog.getByLabel(tf.title, { exact: true }).fill(dinner);
      await dialog.getByLabel(tf.category, { exact: true }).selectOption("date_night");
      await dialog.getByLabel(tf.date, { exact: true }).fill(day);
      await dialog.getByLabel(tf.startTime).fill("19:00");
      await dialog.getByLabel(tf.endTime).fill("18:00");
      await dialog.getByRole("button", { name: tf.save }).click();
      // An end before the start is refused, beside the field.
      await expect(dialog.getByText(en.home.errors.endBeforeStart)).toBeVisible();
      await dialog.getByLabel(tf.endTime).fill("21:30");
      await dialog.getByLabel(tf.location).fill("Le Petit Café");
      await dialog.getByLabel(tf.notes).fill("Wear the blue scarf.");
      await dialog.getByRole("button", { name: tf.save }).click();
      await dialogGone(a);

      // A finds it on its day, with its details.
      await goToMonth(a, target);
      await expect(cell(a, day)).toHaveAccessibleName(/\d+ events?$/);
      await cell(a, day).click();
      let panel = dayPanel(a);
      await expect(panel.getByRole("heading", { level: 4, name: dinner })).toBeVisible();
      await expect(panel.getByText(en.home.types.date_night)).toBeVisible();
      await expect(panel.getByText(/19:00 – 21:30 in /)).toBeVisible();
      await expect(panel.getByText("Le Petit Café")).toBeVisible();
      await expect(panel.getByText("Wear the blue scarf.")).toBeVisible();
      await expect(panel.getByText(tc.addedByYou).first()).toBeVisible();

      // B sees it arrive without reloading, added by A.
      await goToMonth(b, target);
      await expect(cell(b, day)).toContainText(dinner, { timeout: 15_000 });
      await cell(b, day).click();
      panel = dayPanel(b);
      await expect(panel.getByRole("heading", { level: 4, name: dinner })).toBeVisible();
      const dinnerItem = panel.locator("li").filter({ has: b.getByRole("heading", { name: dinner }) });
      await expect(dinnerItem.getByText(/^Added by /)).not.toHaveText(tc.addedByYou);

      // B adds a second event on the same day, from that day: the form starts on it.
      await panel.getByRole("button", { name: /^Add an event on / }).click();
      dialog = b.getByRole("dialog");
      await expect(dialog.getByLabel(tf.date, { exact: true })).toHaveValue(day);
      await dialog.getByLabel(tf.title, { exact: true }).fill(trip);
      await dialog.getByLabel(tf.category, { exact: true }).selectOption("travel");
      await dialog.getByRole("button", { name: tf.save }).click();
      await dialogGone(b);

      // Both are on that day for A, the all-day one first; in Upcoming, the all-day one comes first too.
      await expect(dayPanel(a).getByRole("heading", { level: 4, name: trip })).toBeVisible({ timeout: 15_000 });
      const titles = await dayPanel(a).getByRole("heading", { level: 4 }).allTextContents();
      expect(titles.indexOf(trip)).toBeLessThan(titles.indexOf(dinner));
      const upcomingWidget = a.locator("section[aria-labelledby=home-upcoming]");
      const more = upcomingWidget.getByRole("button", { name: tc.showMore });
      if (await more.count()) await more.click();
      const upcoming = upcomingWidget.locator("li");
      const order = await upcoming.allTextContents();
      const at = (title: string) => order.findIndex((text) => text.includes(title));
      if (at(trip) >= 0 && at(dinner) >= 0) expect(at(trip)).toBeLessThan(at(dinner));

      // A changes B's event; B sees the change.
      await editButton(dayPanel(a), trip).click();
      dialog = a.getByRole("dialog");
      await expect(dialog.getByRole("heading", { name: tf.editTitle })).toBeVisible();
      await dialog.getByLabel(tf.title, { exact: true }).fill(tripRenamed);
      await dialog.getByRole("button", { name: tf.save }).click();
      await dialogGone(a);
      await expect(dayPanel(b).getByRole("heading", { level: 4, name: tripRenamed })).toBeVisible({ timeout: 15_000 });

      // B deletes A's event; A sees it go, and it stays gone after a reload.
      await deleteFromDay(b, dinner);
      await expect(dayPanel(a).getByRole("heading", { level: 4, name: dinner })).toHaveCount(0, { timeout: 15_000 });
      await a.reload();
      await goToMonth(a, target);
      await cell(a, day).click();
      await expect(dayPanel(a).getByRole("heading", { level: 4, name: tripRenamed })).toBeVisible();
      await expect(dayPanel(a).getByRole("heading", { level: 4, name: dinner })).toHaveCount(0);
    } finally {
      // Remove whatever this test left, as A (either of you may delete).
      if (target) {
        await openHome(a);
        await goToMonth(a, target);
        await cell(a, `${target}-15`).click();
        for (const title of created) {
          const heading = dayPanel(a).getByRole("heading", { level: 4, name: title, exact: true });
          await heading.waitFor({ timeout: 3_000 }).catch(() => undefined);
          if (await heading.count()) await deleteFromDay(a, title);
        }
      }
      await a.context().close();
      await b.context().close();
    }
  });
});
