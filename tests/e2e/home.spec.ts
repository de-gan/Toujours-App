import { expect, test } from "@playwright/test";
import { EVENT_TYPES, OTHER_EVENT_TYPES } from "../../src/features/home/constants";
import { eventSchema } from "../../src/features/home/schemas";
import {
  countdown,
  instantToZoned,
  isAllDay,
  isTimeZone,
  reunionPhase,
  zoneCity,
  zonedToInstant,
} from "../../src/features/home/time";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/**
 * Home. Time-zone arithmetic, the countdown and input rules run without a
 * browser. That both of you get the same weekly affirmation, never a draft,
 * and who may change or remove a date are enforced in the database and
 * covered by the rolled-back test in docs/PROPOSED_MIGRATIONS.md (M-27).
 * Nothing here writes data.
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

  test("before, during and after a reunion", () => {
    const reunion = { startAt: "2027-02-14T17:30:00Z", endAt: "2027-02-21T22:59:00Z" };
    expect(reunionPhase(reunion, Date.parse("2027-02-01T00:00:00Z"))).toBe("upcoming");
    expect(reunionPhase(reunion, Date.parse("2027-02-16T00:00:00Z"))).toBe("together");
    expect(reunionPhase(reunion, Date.parse("2027-02-22T00:00:00Z"))).toBe("past");
    expect(reunionPhase({ ...reunion, endAt: null }, Date.parse("2027-02-16T00:00:00Z"))).toBe("past");
  });
});

test.describe("input", () => {
  const date = {
    id: null,
    type: "birthday" as const,
    title: "Léa’s birthday",
    place: "",
    date: "2027-04-03",
    time: null,
    timeZone: "Europe/Paris",
    endDate: null,
  };

  test("a date needs a name, except the reunion", () => {
    expect(eventSchema.safeParse({ ...date, title: "  " }).error?.issues[0].message).toBe("titleRequired");
    expect(eventSchema.safeParse({ ...date, type: "reunion", title: "" }).success).toBe(true);
  });

  test("days, times and zones must be real; the last day can't come first", () => {
    expect(eventSchema.safeParse({ ...date, date: "2027-02-30" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...date, time: "24:00" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...date, timeZone: "Nowhere/Land" }).error?.issues[0].message).toBe("badTimeZone");
    expect(eventSchema.safeParse({ ...date, type: "reunion", endDate: "2027-04-01" }).error?.issues[0].message).toBe(
      "endBeforeStart",
    );
    expect(eventSchema.safeParse({ ...date, id: ID, time: "18:30" }).success).toBe(true);
  });

  test("every occasion the database accepts has a label; the reunion is set from the countdown", () => {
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

  test("Home shows the countdown or the invitation to set it, then Lately and Coming up", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("The art of us");
    await expect(
      page.getByRole("timer").or(page.getByRole("heading", { level: 2, name: en.home.reunion.emptyTitle })),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: en.home.lately.title })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: en.home.coming.title })).toBeVisible();
    await expect(page.getByRole("button", { name: en.home.coming.add })).toBeVisible();
  });

  test("this week's affirmation is shown in the reader's language", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByRole("heading", { level: 2, name: fr.home.affirmation.label })).toBeVisible();
    await expect(page.locator("blockquote[lang]")).toHaveAttribute("lang", "fr");
  });
});
