import { expect, test } from "@playwright/test";
import { featuredCountdown } from "../../src/features/countdowns/time";
import { nextAnniversary, withoutDuplicates } from "../../src/features/home/coming-up";
import { connectionStatus } from "../../src/features/home/connection-status";
import { EVENT_TYPES, OTHER_EVENT_TYPES } from "../../src/features/home/constants";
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
import type { ComingItem, EventView } from "../../src/features/home/types";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/**
 * Home, the dashboard. Time-zone and yearly-date arithmetic, "Coming up"
 * (one entry per occasion), the featured countdown and input rules run
 * without a browser; then the page in both languages, and where each card
 * leads. Countdowns (created, changed, pinned and deleted by both partners)
 * and the daily affirmation have their own tests (countdowns.spec.ts,
 * affirmation.spec.ts). Nothing here writes data.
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

test.describe("coming up", () => {
  const event = (id: string, type: EventView["type"], startAt: string): ComingItem => ({
    kind: "event",
    at: startAt,
    event: { id, type, title: id, startAt, endAt: null, timeZone: "UTC", allDay: true, repeatsYearly: false },
  });

  test("one entry per occasion: a countdown wins over a date, a date over Together since", () => {
    const countdownItem: ComingItem = {
      kind: "countdown",
      at: "2027-05-09T00:00:00.000Z",
      countdown: {
        id: "c",
        category: "birthday",
        title: "Her birthday",
        description: null,
        startAt: "2027-05-09T00:00:00.000Z",
        endAt: null,
        timeZone: "UTC",
        allDay: true,
        icon: null,
        accent: null,
        createdBy: ID,
        repeatsYearly: true,
        main: false,
      },
    };
    const items = withoutDuplicates([
      event("birthday-date", "birthday", "2027-05-09T00:00:00.000Z"),
      countdownItem,
      event("other-birthday", "birthday", "2027-08-01T00:00:00.000Z"),
      event("anniversary-date", "anniversary", "2027-03-02T00:00:00.000Z"),
      { kind: "anniversary", at: "2027-03-02T00:00:00.000Z", years: 4, zone: "UTC" },
      { kind: "present", at: "2027-03-02T00:00:00.000Z", id: "p", label: null },
    ]);
    expect(items.map((item) => (item.kind === "event" ? item.event.id : item.kind))).toEqual([
      "anniversary-date",
      "present",
      "countdown",
      "other-birthday",
    ]);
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
    type: "birthday" as const,
    title: "Léa’s birthday",
    date: "2027-04-03",
    time: null,
    timeZone: "Europe/Paris",
    repeatsYearly: true,
  };

  test("a date needs a name; the reunion is a countdown, not a date here", () => {
    expect(eventSchema.safeParse({ ...date, title: "  " }).error?.issues[0].message).toBe("titleRequired");
    expect(eventSchema.safeParse({ ...date, type: "reunion" }).success).toBe(false);
  });

  test("days, times and zones must be real", () => {
    expect(eventSchema.safeParse({ ...date, date: "2027-02-30" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...date, time: "24:00" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...date, timeZone: "Nowhere/Land" }).error?.issues[0].message).toBe("badTimeZone");
    expect(eventSchema.safeParse({ ...date, id: ID, time: "18:30" }).success).toBe(true);
  });

  test("every occasion the database accepts has a label; the reunion is only offered as a countdown", () => {
    expect(OTHER_EVENT_TYPES).not.toContain("reunion");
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
    const countdowns = page.getByRole("region", { name: en.countdowns.title });
    await expect(
      countdowns
        .locator("[data-countdown]")
        .first()
        .or(countdowns.getByRole("button", { name: en.countdowns.empty.action }))
        .first(),
    ).toBeVisible();
    for (const name of [en.home.sections.overview, en.home.sections.daily, en.home.coming.title]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    for (const name of [en.home.moods.title, en.home.distance.title, en.home.connection.title, en.home.wishes.title]) {
      await expect(page.getByRole("heading", { level: 3, name })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: en.home.coming.add })).toBeVisible();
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
    if (prompt) await expect(page.locator("#connection h3:visible").first()).toHaveText(prompt);
  });

  test("in French", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Bonjour|Bon après-midi|Bonsoir|Encore debout)/);
    for (const name of [fr.home.sections.overview, fr.home.sections.daily, fr.home.coming.title]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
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
