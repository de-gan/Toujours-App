import { expect, test, type Browser, type Page } from "@playwright/test";
import { countdownSchema } from "../../src/features/countdowns/schemas";
import { byCountdownOrder, countdownPhase, daysToGo, daysUntil } from "../../src/features/countdowns/time";
import { countdown as clock } from "../../src/features/home/time";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, partnerCredentials, signedOut } from "./credentials";

/**
 * Countdowns. Day arithmetic and input rules run without a browser; then
 * both partners, each in their own browser, create, change and delete a
 * countdown and see each other's changes without reloading. Who may do what
 * is enforced in the database (rolled-back test of the Phase 2.3 migration).
 */

const paths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) => paths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

test.describe("days", () => {
  test("a countdown's day is the calendar day where it happens", () => {
    // 23:30 in New York on 1 Feb is already 2 Feb in Paris.
    const now = Date.parse("2027-02-02T04:30:00Z");
    expect(daysUntil("2027-02-05T00:00:00+01:00", "Europe/Paris", now)).toBe(3);
    expect(daysUntil("2027-02-05T00:00:00-05:00", "America/New_York", now)).toBe(4);
  });

  test("days count calendar days across a daylight-saving change", () => {
    // Paris moves to summer time on 28 March 2027.
    const now = Date.parse("2027-03-27T10:00:00Z");
    expect(daysUntil("2027-03-29T00:00:00+02:00", "Europe/Paris", now)).toBe(2);
  });

  test("days to go are the featured clock's days, not calendar days", () => {
    // 13 Dec, 14:16 in Guadeloupe; an all-day countdown on Sunday 18 April starts at midnight there.
    const now = Date.parse("2026-12-13T18:16:00Z");
    const reunion = "2027-04-18T00:00:00-04:00";
    expect(daysUntil(reunion, "America/Guadeloupe", now)).toBe(126);
    expect(daysToGo(reunion, now)).toBe(125);
    expect(daysToGo(reunion, now)).toBe(clock(Date.parse(reunion), now).days);
    // Two calendar days away but under two days left: one day to go (then "tomorrow").
    expect(daysToGo("2027-01-01T08:00:00Z", Date.parse("2026-12-30T20:00:00Z"))).toBe(1);
  });

  test("upcoming, today, ongoing and past", () => {
    const zone = "Europe/Paris";
    const trip = { startAt: "2027-07-10T08:00:00Z", endAt: "2027-07-17T21:59:00Z", timeZone: zone };
    expect(countdownPhase(trip, Date.parse("2027-07-01T12:00:00Z"))).toBe("upcoming");
    expect(countdownPhase(trip, Date.parse("2027-07-10T06:00:00Z"))).toBe("today");
    expect(countdownPhase(trip, Date.parse("2027-07-12T12:00:00Z"))).toBe("ongoing");
    expect(countdownPhase(trip, Date.parse("2027-07-18T12:00:00Z"))).toBe("past");
    // Without a last day: still "today" after its time has passed, then past.
    const dinner = { startAt: "2027-07-10T17:00:00Z", endAt: null, timeZone: zone };
    expect(countdownPhase(dinner, Date.parse("2027-07-10T20:00:00Z"))).toBe("today");
    expect(countdownPhase(dinner, Date.parse("2027-07-11T08:00:00Z"))).toBe("past");
  });

  test("coming ones first, soonest first, then the past, most recent first", () => {
    const zone = "UTC";
    const now = Date.parse("2027-05-01T12:00:00Z");
    const at = (startAt: string) => ({ startAt, endAt: null, timeZone: zone });
    const sorted = [
      at("2027-04-20T00:00:00Z"),
      at("2027-06-01T00:00:00Z"),
      at("2027-04-28T00:00:00Z"),
      at("2027-05-03T00:00:00Z"),
    ].sort(byCountdownOrder(now));
    expect(sorted.map((entry) => entry.startAt.slice(0, 10))).toEqual([
      "2027-05-03",
      "2027-06-01",
      "2027-04-28",
      "2027-04-20",
    ]);
  });
});

test.describe("input", () => {
  const value = {
    id: null,
    title: "Our next trip",
    description: "",
    category: "holiday" as const,
    date: "2027-07-10",
    time: null,
    timeZone: "Europe/Paris",
    endDate: null,
    icon: "plane" as const,
    accent: "#6F8296",
    repeatsYearly: false,
    main: false,
  };

  test("a countdown needs a name; the note is optional", () => {
    expect(countdownSchema.safeParse({ ...value, title: "  " }).error?.issues[0].message).toBe("titleRequired");
    const parsed = countdownSchema.parse(value);
    expect(parsed.description).toBeNull();
    expect(parsed.accent).toBe("#6f8296");
  });

  test("days, zones, symbols and colours must be real; the last day can't come first", () => {
    expect(countdownSchema.safeParse({ ...value, date: "2027-02-30" }).success).toBe(false);
    expect(countdownSchema.safeParse({ ...value, timeZone: "Nowhere/Land" }).error?.issues[0].message).toBe(
      "badTimeZone",
    );
    expect(countdownSchema.safeParse({ ...value, endDate: "2027-07-01" }).error?.issues[0].message).toBe(
      "endBeforeStart",
    );
    expect(countdownSchema.safeParse({ ...value, icon: "skull" }).success).toBe(false);
    expect(countdownSchema.safeParse({ ...value, accent: "red" }).success).toBe(false);
    expect(countdownSchema.safeParse({ ...value, accent: null, icon: null }).success).toBe(true);
  });
});

test.describe("labels", () => {
  test("English and French cover the same countdown and affirmation strings", () => {
    expect(paths(fr.countdowns).sort()).toEqual(paths(en.countdowns).sort());
    expect(paths(fr.affirmation).sort()).toEqual(paths(en.affirmation).sort());
    expect(fr.countdowns.accents).toHaveLength(en.countdowns.accents.length);
  });
});

/* ------------------------------------------------------------ both partners */

test.describe("both partners", () => {
  test.describe.configure({ mode: "serial" });

  async function signIn(browser: Browser, account: { email: string; password: string }): Promise<Page> {
    const context = await browser.newContext({ storageState: signedOut, viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto("/en/sign-in");
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/(en|fr)$/);
    await expect(page.getByRole("region", { name: en.countdowns.title })).toBeVisible();
    return page;
  }

  // The next countdown is shown large ("until …"); the others as cards.
  const cardOf = (page: Page, title: string) =>
    page.locator("[data-countdown]").filter({ has: page.getByRole("heading", { name: new RegExp(`(^|until )${title}$`) }) });

  test("both create, change and delete countdowns, and see each other's changes live", async ({ browser }, testInfo) => {
    test.skip(!credentials || !partnerCredentials, "needs both test accounts in .env.local");
    test.skip(testInfo.project.name !== "desktop", "one run at a time on the shared space");
    test.setTimeout(120_000);

    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    const stamp = Date.now();
    const title = `Countdown check ${stamp}`;
    const changed = `Countdown changed ${stamp}`;
    const second = `Second countdown ${stamp}`;

    try {
      // A adds one far in the future, with a symbol and a colour.
      const open = async (page: Page) => {
        const add = page.getByRole("button", { name: en.countdowns.add });
        const first = page.getByRole("button", { name: en.countdowns.empty.action });
        await add.or(first).first().click();
        return page.getByRole("dialog");
      };
      let dialog = await open(a);
      await dialog.getByLabel(en.countdowns.form.title).fill(title);
      await dialog.getByLabel(en.countdowns.form.category).selectOption("holiday");
      await dialog.getByLabel(en.countdowns.form.date, { exact: true }).fill("2031-07-10");
      await dialog.getByLabel(en.countdowns.form.note).fill("Somewhere warm.");
      await dialog.getByRole("radio", { name: en.countdowns.icons.plane }).click();
      await dialog.getByRole("radio", { name: en.countdowns.accents[5] }).click();
      await dialog.getByRole("button", { name: en.countdowns.form.save }).click();
      await expect(dialog).toBeHidden();
      await expect(cardOf(a, title)).toBeVisible();

      // B sees it arrive, with the right day count, without reloading.
      await expect(cardOf(b, title)).toBeVisible({ timeout: 15_000 });
      await expect(cardOf(b, title)).toContainText("Somewhere warm.");
      await expect(cardOf(b, title)).toHaveAttribute("data-phase", "upcoming");

      // B adds a second one, later, and pins it to lead Home: A sees it featured ("until …").
      dialog = await open(b);
      await dialog.getByLabel(en.countdowns.form.title).fill(second);
      await dialog.getByLabel(en.countdowns.form.date, { exact: true }).fill("2032-01-01");
      await dialog.getByLabel(en.countdowns.form.main).check();
      await dialog.getByRole("button", { name: en.countdowns.form.save }).click();
      await expect(dialog).toBeHidden();
      await expect(a.getByRole("heading", { level: 2, name: `until ${second}` })).toBeVisible({ timeout: 15_000 });
      // Both are on the calendar too: Upcoming lists them (years ahead, so possibly under "Show more").
      const more = a.getByRole("button", { name: en.home.calendar.showMore });
      if (await more.count()) await more.click();
      await expect(
        a.getByRole("button", { name: en.home.calendar.show.replace("{title}", title), exact: true }),
      ).toBeVisible();

      // B changes A's countdown; A sees the change.
      await b.getByRole("button", { name: `Change “${title}”` }).click();
      dialog = b.getByRole("dialog");
      await dialog.getByLabel(en.countdowns.form.title).fill(changed);
      await dialog.getByRole("button", { name: en.countdowns.form.save }).click();
      await expect(dialog).toBeHidden();
      await expect(cardOf(a, changed)).toBeVisible({ timeout: 15_000 });
      await expect(cardOf(a, title)).toHaveCount(0);

      // A deletes B's; B sees it go.
      await a.getByRole("button", { name: `Change “${second}”` }).click();
      dialog = a.getByRole("dialog");
      await dialog.getByRole("button", { name: en.countdowns.form.remove }).click();
      await dialog.getByRole("button", { name: en.countdowns.form.confirmRemove }).click();
      await expect(dialog).toBeHidden();
      await expect(cardOf(b, second)).toHaveCount(0, { timeout: 15_000 });
    } finally {
      // Remove whatever this test left, as either partner (both may delete).
      await a.reload();
      // The countdowns stream in: wait for them (or the invitation) before counting.
      await a
        .locator("[data-countdown]")
        .first()
        .or(a.getByRole("button", { name: en.countdowns.empty.action }))
        .waitFor({ timeout: 15_000 })
        .catch(() => undefined);
      for (const name of [title, changed, second]) {
        const edit = a.getByRole("button", { name: `Change “${name}”` });
        if (!(await edit.count())) continue;
        await edit.click();
        const dialog = a.getByRole("dialog");
        await dialog.getByRole("button", { name: en.countdowns.form.remove }).click();
        await dialog.getByRole("button", { name: en.countdowns.form.confirmRemove }).click();
        await expect(dialog).toBeHidden();
      }
      await a.context().close();
      await b.context().close();
    }
  });
});
