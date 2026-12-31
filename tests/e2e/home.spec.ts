import { expect, test } from "./fixtures";
import { featuredCountdown } from "../../src/features/countdowns/time";
import {
  addMonths,
  byDay,
  monthGrid,
  nextAnniversary,
  occurrencesBetween,
  upcoming,
  weekday,
} from "../../src/features/home/calendar";
import { connectionStatus } from "../../src/features/home/connection-status";
import { CALENDAR_CATEGORIES, EVENT_TYPES, TYPE_COLOR } from "../../src/features/home/constants";
import { eventSchema } from "../../src/features/home/schemas";
import {
  countdown,
  instantToZoned,
  isAllDay,
  isTimeZone,
  nextOccurrence,
  zoneCity,
  zonedToInstant,
} from "../../src/features/home/time";
import type { CalendarData, EventView } from "../../src/features/home/types";
import {
  DEFAULT_LAYOUT,
  addWidget,
  availableWidgets,
  layoutSchema,
  moveWidget,
  normalizeLayout,
  removeWidget,
  resizeWidget,
  setHidden,
} from "../../src/features/home/widgets/layout";
import { WIDGETS, WIDGET_IDS } from "../../src/features/home/widgets/registry";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";
import { anotherMood, deleteCheckIn, myMood, shareMood } from "./mood";

/**
 * Home, the dashboard. Time-zone and yearly-date arithmetic, the shared
 * calendar (month grid, which days events cover, the upcoming list), the
 * featured countdown and input rules run without a browser; then the page
 * in both languages, and where each card leads. The calendar with both
 * partners (calendar.spec.ts), countdowns (countdowns.spec.ts) and the daily
 * affirmation (affirmation.spec.ts) have their own tests. Nothing here
 * writes data.
 */

const ID = "3f8b1e9a-2c4d-4e6f-8a1b-9c0d2e3f4a5b";

const paths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) => paths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

test.describe("time zones", () => {
  test("a date is read where it happens", () => {
    expect(zonedToInstant("2027-02-14", "18:30", "Europe/Paris")).toBe("2027-02-14T17:30:00.000Z");
    expect(zonedToInstant("2027-07-14", "18:30", "Europe/Paris")).toBe("2027-07-14T16:30:00.000Z");
    expect(zonedToInstant("2027-02-14", "18:30", "America/Toronto")).toBe("2027-02-14T23:30:00.000Z");
    expect(instantToZoned("2027-02-14T17:30:00.000Z", "Europe/Paris")).toEqual({ date: "2027-02-14", time: "18:30" });
    expect(instantToZoned("2027-02-14T17:30:00.000Z", "Asia/Tokyo")).toEqual({ date: "2027-02-15", time: "02:30" });
  });

  test("a time skipped by daylight saving moves forward, never back", () => {
    // 02:30 doesn't exist in New York on 14 March 2027: it becomes 03:30 EDT.
    expect(zonedToInstant("2027-03-14", "02:30", "America/New_York")).toBe("2027-03-14T07:30:00.000Z");
  });

  test("a date set without a time is the whole day where it happens", () => {
    expect(isAllDay(zonedToInstant("2027-01-01", "00:00", "Asia/Tokyo"), "Asia/Tokyo")).toBe(true);
    expect(isAllDay(zonedToInstant("2027-01-01", "09:00", "Asia/Tokyo"), "Asia/Tokyo")).toBe(false);
  });

  test("only real time zones are accepted", () => {
    expect(isTimeZone("Europe/Paris")).toBe(true);
    expect(isTimeZone("UTC")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
    expect(zoneCity("America/Port_of_Spain")).toBe("Port of Spain");
  });
});

test.describe("countdown", () => {
  test("counts whole days, hours, minutes and seconds, and stops at zero", () => {
    const now = Date.parse("2027-01-01T00:00:00Z");
    expect(countdown(Date.parse("2027-01-02T01:02:03Z"), now)).toEqual({ days: 1, hours: 1, minutes: 2, seconds: 3 });
    expect(countdown(now - 5000, now)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  const at = (startAt: string, extra: { main?: boolean; category?: string } = {}) => ({
    startAt,
    endAt: null,
    timeZone: "UTC",
    main: extra.main ?? false,
    category: extra.category ?? "custom",
  });

  test("Home features the pinned countdown, else the next reunion, else the soonest; never a past one", () => {
    const now = Date.parse("2027-05-01T12:00:00Z");
    const soon = at("2027-05-03T00:00:00Z");
    const reunion = at("2027-06-01T00:00:00Z", { category: "reunion" });
    const pinned = at("2027-09-01T00:00:00Z", { main: true });
    const pastPinned = at("2027-04-01T00:00:00Z", { main: true });
    expect(featuredCountdown([soon, reunion, pinned], now)).toBe(pinned);
    expect(featuredCountdown([soon, reunion, pastPinned], now)).toBe(reunion);
    expect(featuredCountdown([soon, pastPinned], now)).toBe(soon);
    expect(featuredCountdown([pastPinned], now)).toBeNull();
  });
});

test.describe("yearly dates", () => {
  const birthday = { startAt: zonedToInstant("1998-05-09", "00:00", "Europe/Paris"), endAt: null, timeZone: "Europe/Paris" };

  test("a yearly date comes back on its day where it happens, until that day is over", () => {
    const next = (now: string) => instantToZoned(nextOccurrence(birthday, Date.parse(now)).startAt, "Europe/Paris").date;
    expect(next("2027-03-01T12:00:00Z")).toBe("2027-05-09");
    // Still its day in Paris at 23:00 local: it stays today's.
    expect(next("2027-05-09T21:00:00Z")).toBe("2027-05-09");
    expect(next("2027-05-09T22:30:00Z")).toBe("2028-05-09");
  });

  test("29 February is kept in leap years and falls on the 28th otherwise; a future date is left alone", () => {
    const leap = { startAt: "2024-02-29T12:00:00.000Z", endAt: null, timeZone: "UTC" };
    expect(nextOccurrence(leap, Date.parse("2027-01-10T00:00:00Z")).startAt).toBe("2027-02-28T12:00:00.000Z");
    expect(nextOccurrence(leap, Date.parse("2028-01-10T00:00:00Z")).startAt).toBe("2028-02-29T12:00:00.000Z");
    const later = { startAt: "2031-08-01T00:00:00.000Z", endAt: null, timeZone: "UTC" };
    expect(nextOccurrence(later, Date.parse("2027-01-01T00:00:00Z")).startAt).toBe(later.startAt);
  });

  test("an occasion that lasts keeps its length", () => {
    const trip = { startAt: "2025-07-10T08:00:00.000Z", endAt: "2025-07-17T21:00:00.000Z", timeZone: "UTC" };
    expect(nextOccurrence(trip, Date.parse("2027-07-12T00:00:00Z"))).toEqual({
      startAt: "2027-07-10T08:00:00.000Z",
      endAt: "2027-07-17T21:00:00.000Z",
    });
  });

  test("your anniversary comes from Together since, counted in years, and today counts", () => {
    const zone = "America/New_York";
    expect(nextAnniversary("2023-12-20", zone, Date.parse("2026-12-13T17:00:00Z"))).toEqual({
      at: zonedToInstant("2026-12-20", "00:00", zone),
      years: 3,
    });
    expect(nextAnniversary("2023-12-13", zone, Date.parse("2026-12-13T17:00:00Z"))?.years).toBe(3);
    expect(nextAnniversary("2023-12-01", zone, Date.parse("2026-12-13T17:00:00Z"))?.years).toBe(4);
    // Not a year yet: nothing to celebrate.
    expect(nextAnniversary("2026-12-20", zone, Date.parse("2026-12-13T17:00:00Z"))).toBeNull();
  });
});

test.describe("calendar", () => {
  const event = (id: string, startAt: string, extra: Partial<EventView> = {}): EventView => ({
    id,
    type: "custom",
    title: id,
    description: null,
    location: null,
    startAt,
    endAt: null,
    timeZone: "UTC",
    allDay: startAt.endsWith("T00:00:00.000Z"),
    repeatsYearly: false,
    accent: null,
    createdBy: ID,
    countdown: null,
    ...extra,
  });
  const data = (events: EventView[], extra: Partial<CalendarData> = {}): CalendarData => ({
    events,
    scheduled: [],
    togetherSince: null,
    dayZone: "UTC",
    checkedAt: 0,
    ...extra,
  });

  test("a month is whole weeks, Sunday to Saturday", () => {
    const december = monthGrid("2026-12");
    expect(december[0]).toBe("2026-11-29");
    expect(december.at(-1)).toBe("2027-01-02");
    expect(december).toHaveLength(35);
    expect(december.every((day, index) => weekday(day) === index % 7)).toBe(true);
    // February 2026 starts on a Sunday and has 28 days: four weeks exactly.
    expect(monthGrid("2026-02")).toHaveLength(28);
    expect(monthGrid("2026-08")).toHaveLength(42);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });

  test("an event falls on its day where it happens, and several share a day, all-day ones first", () => {
    const paris = event("paris", "2026-12-14T23:30:00.000Z", { timeZone: "Europe/Paris" });
    const days = byDay(
      occurrencesBetween(
        data([
          event("dinner", "2026-12-15T19:00:00.000Z"),
          event("lunch", "2026-12-15T12:00:00.000Z"),
          event("all day", "2026-12-15T00:00:00.000Z"),
          paris,
        ]),
        "2026-11-29",
        "2027-01-02",
        "America/New_York",
      ),
      "2026-11-29",
      "2027-01-02",
    );
    // 23:30 UTC on the 14th is 00:30 on the 15th in Paris.
    expect(days.get("2026-12-14")).toBeUndefined();
    expect(days.get("2026-12-15")?.map((o) => o.key.split(":")[1])).toEqual(["all day", "paris", "lunch", "dinner"]);
  });

  test("an event that lasts covers each of its days; a yearly one comes back each year from its first", () => {
    const trip = event("trip", "2026-12-30T00:00:00.000Z", { endAt: "2027-01-02T23:59:00.000Z", type: "travel" });
    const birthday = event("birthday", "1998-01-01T00:00:00.000Z", { repeatsYearly: true, type: "birthday" });
    const late = event("late", "2027-01-01T00:00:00.000Z", { repeatsYearly: true });
    const days = byDay(occurrencesBetween(data([trip, birthday, late]), "2026-12-27", "2027-01-02", "UTC"), "2026-12-27", "2027-01-02");
    expect(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"].every((day) => days.get(day)?.length)).toBe(true);
    expect(days.get("2027-01-01")?.map((o) => o.key.split(":")[1]).sort()).toEqual(["birthday", "late", "trip"]);
    const before = byDay(occurrencesBetween(data([late]), "2025-12-28", "2026-01-03", "UTC"), "2025-12-28", "2026-01-03");
    expect(before.size).toBe(0);
    // Its colour is its own, else its category's.
    expect(occurrencesBetween(data([trip]), "2026-12-30", "2026-12-30", "UTC")[0].color).toBe(TYPE_COLOR.travel);
    const tinted = event("tinted", "2026-12-30T00:00:00.000Z", { accent: "#123456" });
    expect(occurrencesBetween(data([tinted]), "2026-12-30", "2026-12-30", "UTC")[0].color).toBe("#123456");
  });

  test("your anniversary comes each year from Together since, unless you entered it yourself", () => {
    const since = { togetherSince: "2023-12-20" };
    const shown = occurrencesBetween(data([], since), "2026-12-01", "2026-12-31", "UTC");
    expect(shown.map((o) => [o.firstDay, o.item.kind === "anniversary" && o.item.years])).toEqual([["2026-12-20", 3]]);
    const entered = event("ours", "2026-12-20T00:00:00.000Z", { type: "anniversary" });
    expect(occurrencesBetween(data([entered], since), "2026-12-01", "2026-12-31", "UTC").map((o) => o.item.kind)).toEqual([
      "event",
    ]);
  });

  test("upcoming: soonest first, nothing over, yearly ones at their next time, today's all-day ones kept", () => {
    const now = Date.parse("2026-12-13T15:00:00Z");
    const list = upcoming(
      data(
        [
          event("past", "2026-12-10T10:00:00.000Z"),
          event("this morning", "2026-12-13T09:00:00.000Z"),
          event("today", "2026-12-13T00:00:00.000Z"),
          event("ends tonight", "2026-12-13T14:00:00.000Z", { endAt: "2026-12-13T20:00:00.000Z" }),
          event("later", "2027-03-01T10:00:00.000Z"),
          event("birthday", "1998-01-05T00:00:00.000Z", { repeatsYearly: true }),
        ],
        { togetherSince: "2020-12-20", scheduled: [{ kind: "present", at: "2026-12-24T18:00:00.000Z", id: "p", label: null }] },
      ),
      now,
      "UTC",
      10,
    );
    expect(list.map((o) => (o.item.kind === "event" ? o.item.event.id : o.item.kind))).toEqual([
      "today",
      "ends tonight",
      "anniversary",
      "present",
      "birthday",
      "later",
    ]);
    expect(list.find((o) => o.key.includes("birthday"))?.firstDay).toBe("2027-01-05");
    expect(upcoming(data([]), now, "UTC", 10)).toEqual([]);
  });

  test("Daily Connection: not started, your turn, waiting, both", () => {
    const answer = { answer: "x", choice: null, doneAt: null, updatedAt: "2027-01-01T00:00:00Z" };
    const partner = { ...answer, userId: ID, revealed: false };
    expect(connectionStatus({ mine: null, partner: null })).toBe("notStarted");
    expect(connectionStatus({ mine: null, partner })).toBe("yourTurn");
    expect(connectionStatus({ mine: answer, partner: null })).toBe("waiting");
    expect(connectionStatus({ mine: answer, partner })).toBe("complete");
  });
});

test.describe("input", () => {
  const date = {
    id: null,
    type: "date_night" as const,
    title: "Dinner at Léa’s",
    description: "",
    location: "  ",
    date: "2027-04-03",
    startTime: null,
    endTime: null,
    timeZone: "Europe/Paris",
    accent: null,
    repeatsYearly: false,
  };

  test("an event needs a name; blank optional fields are left empty", () => {
    expect(eventSchema.safeParse({ ...date, title: "  " }).error?.issues[0].message).toBe("titleRequired");
    const parsed = eventSchema.parse(date);
    expect([parsed.description, parsed.location]).toEqual([null, null]);
    expect(eventSchema.safeParse({ ...date, type: "reunion" }).success).toBe(true);
    expect(eventSchema.safeParse({ ...date, type: "picnic" }).success).toBe(false);
  });

  test("days, times, zones and colours must be real; an end comes after its start", () => {
    expect(eventSchema.safeParse({ ...date, date: "2027-02-30" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...date, startTime: "24:00" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...date, timeZone: "Nowhere/Land" }).error?.issues[0].message).toBe("badTimeZone");
    expect(eventSchema.safeParse({ ...date, accent: "red" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...date, endTime: "20:00" }).error?.issues[0].message).toBe("startTimeRequired");
    expect(eventSchema.safeParse({ ...date, startTime: "20:00", endTime: "19:00" }).error?.issues[0].message).toBe(
      "endBeforeStart",
    );
    expect(
      eventSchema.safeParse({ ...date, id: ID, startTime: "18:30", endTime: "21:00", accent: "#8e819e" }).success,
    ).toBe(true);
  });

  test("every category the database accepts has a label, and the calendar offers the suggested ones", () => {
    expect([...CALENDAR_CATEGORIES].sort()).toEqual(
      ["anniversary", "birthday", "custom", "date_night", "reunion", "special", "travel"].sort(),
    );
    for (const type of EVENT_TYPES) {
      expect(en.home.types[type]).toBeTruthy();
      expect(fr.home.types[type]).toBeTruthy();
    }
  });
});

test.describe("labels", () => {
  test("English and French cover the same Home strings", () => {
    expect(paths(fr.home).sort()).toEqual(paths(en.home).sort());
  });
});

test.describe("widget layout", () => {
  test("every widget offers its default size, and the default layout is valid, complete and saveable", () => {
    for (const id of WIDGET_IDS) expect(WIDGETS[id].sizes).toContain(WIDGETS[id].defaultSize);
    expect(layoutSchema.safeParse(DEFAULT_LAYOUT).success).toBe(true);
    expect(normalizeLayout(DEFAULT_LAYOUT)).toEqual(DEFAULT_LAYOUT);
    expect(DEFAULT_LAYOUT.map((item) => item.widget).sort()).toEqual([...WIDGET_IDS].sort());
    expect(availableWidgets(DEFAULT_LAYOUT)).toEqual([]);
  });

  test("a stored layout is read safely: unknown widgets, repeats and sizes a widget lacks never reach the page", () => {
    const read = normalizeLayout([
      { id: "a", widget: "moods", size: "large", hidden: false },
      { id: "b", widget: "from-a-newer-version", size: "small", hidden: false },
      { id: "c", widget: "moods", size: "small", hidden: false },
      { id: "a", widget: "distance", size: "small", hidden: false },
      { id: "d", widget: "calendar", size: "small", hidden: "yes" },
      { id: "bad id!", widget: "wishes", size: "small", hidden: false },
      "nonsense",
      null,
    ]);
    expect(read).toEqual([
      { id: "a", widget: "moods", size: "large", hidden: false },
      // The calendar comes only large; "yes" isn't true.
      { id: "d", widget: "calendar", size: "large", hidden: false },
    ]);
    expect(normalizeLayout({ not: "a list" })).toEqual([]);
  });

  test("editing: add, remove, resize, hide and move change only what they say", () => {
    let layout = removeWidget(DEFAULT_LAYOUT, "default-distance");
    expect(layout.some((item) => item.widget === "distance")).toBe(false);
    expect(availableWidgets(layout)).toEqual(["distance"]);
    layout = addWidget(layout, "distance", "large");
    const added = layout.at(-1)!;
    expect(added.widget).toBe("distance");
    // Distance doesn't come large: its default instead.
    expect(added.size).toBe("medium");
    expect(added.id).toMatch(/^distance-[a-z0-9]+$/);
    expect(addWidget(layout, "distance", "small")).toBe(layout);

    layout = resizeWidget(layout, "default-moods", "large");
    expect(layout.find((item) => item.id === "default-moods")?.size).toBe("large");
    expect(resizeWidget(layout, "default-calendar", "small").find((item) => item.widget === "calendar")?.size).toBe("large");

    layout = setHidden(layout, "default-wishes", true);
    expect(layout.find((item) => item.widget === "wishes")?.hidden).toBe(true);

    const moved = moveWidget(layout, layout.length - 1, 0);
    expect(moved[0].widget).toBe("distance");
    expect(moved.slice(1).map((item) => item.id)).toEqual(layout.slice(0, -1).map((item) => item.id));
    expect(layoutSchema.safeParse(moved).success).toBe(true);
  });

  test("what may be saved: the shape the database checks too", () => {
    const ok = { id: "x", widget: "moods", size: "small", hidden: false };
    expect(layoutSchema.safeParse([ok]).success).toBe(true);
    expect(layoutSchema.safeParse([{ ...ok, size: "huge" }]).success).toBe(false);
    expect(layoutSchema.safeParse([ok, ok]).success).toBe(false);
    expect(layoutSchema.safeParse([{ ...ok, extra: 1 }]).success).toBe(false);
    expect(layoutSchema.safeParse([{ ...ok, config: { note: "x".repeat(3000) } }]).success).toBe(false);
    expect(layoutSchema.safeParse(Array.from({ length: 41 }, (_, i) => ({ ...ok, id: `w${i}` }))).success).toBe(false);
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("Home requires a session", async ({ page }) => {
    await page.goto("/fr");
    // Home is where signing in leads anyway, so no `next` is added.
    await expect(page).toHaveURL(/\/fr\/sign-in$/);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("the dashboard: a greeting, the countdowns, both of you, today, and what's coming", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Good (morning|afternoon|evening), .+|Still up, .+\?)$/);
    // The default widgets, each its own section.
    const featured = page.locator("li[data-widget=countdown]");
    await expect(
      featured
        .locator("[data-countdown]")
        .or(featured.getByRole("button", { name: en.countdowns.empty.action }))
        .first(),
    ).toBeVisible();
    for (const name of [
      en.countdowns.title,
      en.home.calendar.title,
      en.home.calendar.upcoming,
      en.home.moods.title,
      en.home.distance.title,
      en.home.connection.title,
      en.home.wishes.title,
    ]) {
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
  });

  test("each card leads where it says", async ({ page }) => {
    await page.goto("/en");
    const checkIn = page.getByRole("link", { name: en.home.moods.open });
    await expect(checkIn.first()).toHaveAttribute("href", "/en/together#check-in");
    await expect(page.getByRole("link", { name: en.home.wishes.open })).toHaveCount(2);
    const connection = page.getByRole("link", { name: en.home.connection.open });
    await expect(connection).toHaveAttribute("href", "/en/together#connection");
    // Today's activity on Home is the one on Together.
    const prompt = (await page.locator("#home-connection-prompt").textContent())?.trim();
    await connection.click();
    await expect(page).toHaveURL(/\/en\/together#connection$/);
    if (!prompt) return;
    const heading = page.locator("#connection h3:visible").first();
    await expect(heading).toBeVisible();
    if ((await heading.textContent()) !== en.together.connection.wouldYouRather) return void (await expect(heading).toHaveText(prompt));
    // "Would you rather": Together splits the question into its two choices.
    const choices = page.locator("#connection").getByRole("group", { name: en.together.connection.wouldYouRather }).first().getByRole("button");
    await expect(choices).toHaveCount(2);
    for (const choice of await choices.locator("span.font-serif").allTextContents()) {
      expect(prompt.toLowerCase()).toContain(choice.trim().toLowerCase());
    }
  });

  test("in French", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Bonjour|Bon après-midi|Bonsoir|Encore debout)/);
    for (const name of [fr.home.calendar.title, fr.home.moods.title, fr.home.widgets.edit]) {
      await expect(page.getByRole("heading", { level: 2, name }).or(page.getByRole("button", { name })).first()).toBeVisible();
    }
  });

  test("today's affirmation is shown in the reader's language", async ({ page }) => {
    await page.goto("/fr");
    await expect(
      page.getByRole("heading", { level: 2, name: new RegExp(`^(${fr.affirmation.title}|${fr.affirmation.revealed})$`) }),
    ).toBeVisible();
    await expect(page.locator("#home-affirmation-text")).toHaveAttribute("lang", "fr");
  });
});

test.describe("mood card", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("on a phone, the quick check-in fits the screen and closes without saving", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "the phone run of the dialog");
    await page.goto("/en");
    await myMood(page).click();
    const dialog = page.getByRole("dialog", { name: en.together.checkIn.quickTitle });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    const width = page.viewportSize()!.width;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await expect(dialog.getByRole("radio").first()).toBeVisible();
    await expect(dialog.getByRole("button", { name: en.together.checkIn.save })).toBeVisible();
    await dialog.getByRole("button", { name: en.together.bucket.cancel }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("your half opens the quick check-in, shows the new mood at once, and keeps it after a reload", async ({ page }, testInfo) => {
    // Saves as the shared test account: one run, so a parallel run can't be the newer check-in.
    test.skip(testInfo.project.name !== "desktop", "one run is enough: it writes to the shared space");
    await page.goto("/en");
    const card = page.getByRole("region", { name: en.home.moods.title });
    await expect(myMood(page)).toBeVisible();
    await expect(myMood(page)).toHaveAttribute("aria-haspopup", "dialog");
    await expect(myMood(page)).toHaveCSS("cursor", "pointer");
    const mood = await anotherMood(page);
    const note = `Home mood ${Date.now()}`;
    try {
      // Closing without saving changes nothing.
      await myMood(page).click();
      await page.getByRole("dialog").getByRole("button", { name: en.together.bucket.cancel }).click();
      await expect(page.getByRole("dialog")).toBeHidden();

      await shareMood(page, mood, note);
      await expect(myMood(page)).toHaveAttribute("aria-label", `Change your mood (now: ${mood})`);
      await expect(card.getByText(note)).toBeVisible();

      await page.reload();
      await expect(myMood(page)).toHaveAttribute("aria-label", `Change your mood (now: ${mood})`);
      await expect(card.getByText(note)).toBeVisible();
      // Together shows the same check-in.
      await page.goto("/en/together/check-ins");
      await expect(page.getByRole("listitem").filter({ hasText: note })).toHaveCount(1);
    } finally {
      await deleteCheckIn(page, note);
    }
  });
});


test.describe("editing Home", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  // Looks only: nothing is saved (the layout that changes is tested in integration.spec, as the partner).
  test("Edit Home shows the controls, the options and the library; Done leaves a clean Home", async ({ page }) => {
    const tw = en.home.widgets;
    await page.goto("/en");
    const moves = page.getByRole("button", { name: /^Move / });
    await expect(page.getByRole("button", { name: tw.edit })).toBeVisible();
    await expect(moves).toHaveCount(0);
    await expect(page.locator("li[data-widget]").first()).toBeVisible();
    const widgets = await page.locator("li[data-widget]").count();

    await page.getByRole("button", { name: tw.edit }).click();
    const bar = page.getByRole("region", { name: tw.editing });
    await expect(bar).toBeVisible();
    await expect(moves).toHaveCount(widgets);
    await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(widgets);
    // Inside a widget nothing can be pressed while editing.
    await expect(page.locator("li[data-widget] [inert]")).toHaveCount(widgets);
    // Nothing reaches past the screen's edge, on a phone either.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // A widget's options: its sizes, hide and remove; closing changes nothing.
    await page.getByRole("button", { name: tw.options.replace("{name}", tw.items.moods.name) }).click();
    const options = page.getByRole("dialog", { name: tw.items.moods.name });
    await expect(options.getByRole("radio")).toHaveCount(3);
    await expect(options.getByRole("button", { name: tw.hide })).toBeVisible();
    await expect(options.getByRole("button", { name: tw.remove })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    // The library: what isn't on Home, or that everything is.
    await bar.getByRole("button", { name: tw.add }).click();
    const library = page.getByRole("dialog", { name: tw.library.title });
    await expect(
      library.getByText(tw.library.allAdded).or(library.getByRole("button", { name: /^Add / }).first()),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    // Preview hides the controls; back to editing brings them back.
    await bar.getByRole("button", { name: tw.preview }).click();
    await expect(moves).toHaveCount(0);
    await bar.getByRole("button", { name: tw.backToEditing }).click();
    await expect(moves).toHaveCount(widgets);

    await bar.getByRole("button", { name: tw.done }).click();
    await expect(bar).toBeHidden();
    await expect(moves).toHaveCount(0);
    await expect(page.locator("li[data-widget] [inert]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: tw.edit })).toBeVisible();
  });
});
