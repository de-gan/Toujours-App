import { expect, test } from "@playwright/test";
import { MOODS, MOOD_LIFT, MOOD_NOTE_MAX } from "../../src/features/together/constants";
import {
  bucketItemSchema,
  completionSchema,
  dayToTimestamp,
  locationSchema,
  moodSchema,
  placeQuerySchema,
} from "../../src/features/together/schemas";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/**
 * Together. Input rules run without a browser; who may see or change what
 * (private moods, creator-only edits, hidden coordinates) is enforced by RLS
 * and covered by the rolled-back database test in docs/PROPOSED_MIGRATIONS.md
 * (M-25). Nothing here writes data.
 */

const ID = "3f8b1e9a-2c4d-4e6f-8a1b-9c0d2e3f4a5b";

/** Every leaf path of a dictionary branch, to compare the two languages. */
const paths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) => paths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

test.describe("moods", () => {
  test("only the database's moods are accepted, notes are short and blank notes are dropped", () => {
    expect(moodSchema.parse({ mood: "happy", note: "  ", visibility: "shared" }).note).toBeNull();
    expect(moodSchema.safeParse({ mood: "ecstatic", note: null, visibility: "shared" }).success).toBe(false);
    expect(moodSchema.safeParse({ mood: "low", note: null, visibility: "everyone" }).success).toBe(false);
    expect(
      moodSchema.safeParse({ mood: "low", note: "x".repeat(MOOD_NOTE_MAX + 1), visibility: "private" }).success,
    ).toBe(false);
  });

  test("the chart places moods from brightest to heaviest, in the order they are offered", () => {
    const lifts = MOODS.map((mood) => MOOD_LIFT[mood]);
    expect(lifts[0]).toBe(1);
    expect(lifts.at(-1)).toBe(0);
    for (let i = 1; i < lifts.length; i++) expect(lifts[i]).toBeLessThan(lifts[i - 1]);
  });
});

test.describe("bucket list", () => {
  test("a title is required and trimmed; empty descriptions become null", () => {
    expect(
      bucketItemSchema.safeParse({ title: "   ", description: null, targetDate: null }).error?.issues[0].message,
    ).toBe("titleRequired");
    const parsed = bucketItemSchema.parse({ title: " Lisbon by night ", description: "", targetDate: "2027-06-01" });
    expect(parsed).toEqual({ title: "Lisbon by night", description: null, targetDate: "2027-06-01" });
    expect(bucketItemSchema.safeParse({ title: "x", description: null, targetDate: "2027-02-30" }).success).toBe(false);
  });

  test("a completion day is real and not in the future", () => {
    expect(completionSchema.safeParse({ id: ID, completedOn: "2026-12-01", started: true }).success).toBe(true);
    expect(completionSchema.safeParse({ id: ID, completedOn: null, started: false }).success).toBe(true);
    expect(completionSchema.safeParse({ id: ID, completedOn: "2999-01-01", started: true }).success).toBe(false);
    expect(completionSchema.safeParse({ id: "nope", completedOn: null, started: true }).success).toBe(false);
  });

  test("a completion day is stored at midday UTC and shown as a UTC calendar day", () => {
    // Shown in the viewer's zone, midday UTC would already be tomorrow in
    // Auckland; the bucket list therefore formats completion days in UTC.
    const stored = dayToTimestamp("2026-07-14");
    expect(stored).toBe("2026-07-14T12:00:00.000Z");
    expect(new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(new Date(stored))).toBe("2026-07-14");
  });
});

test.describe("distance", () => {
  test("searches are short and locations carry a valid time zone", () => {
    expect(placeQuerySchema.safeParse("L").success).toBe(false);
    expect(placeQuerySchema.parse("  Lyon ")).toBe("Lyon");
    const place = { label: "Lyon, France", latitude: 45.76, longitude: 4.84, timezone: "Europe/Paris", sharing: true };
    expect(locationSchema.safeParse(place).success).toBe(true);
    expect(locationSchema.safeParse({ ...place, timezone: "Mars/Olympus" }).success).toBe(false);
    expect(locationSchema.safeParse({ ...place, latitude: 91 }).success).toBe(false);
  });
});

test.describe("labels", () => {
  test("English and French cover the same Together strings", () => {
    expect(paths(fr.together).sort()).toEqual(paths(en.together).sort());
    for (const mood of MOODS) {
      expect(en.together.moods.labels[mood]).toBeTruthy();
      expect(fr.together.moods.labels[mood]).toBeTruthy();
    }
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("Together requires a session", async ({ page }) => {
    await page.goto("/fr/together");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Ftogether$/);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("the page shows the distance, moods and bucket list", async ({ page }) => {
    await page.goto("/en/together");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Together");
    for (const name of Object.values(en.together.sections)) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    await expect(page.getByRole("radio", { name: en.together.moods.labels.happy })).toBeVisible();
  });

  test("French labels", async ({ page }) => {
    await page.goto("/fr/together");
    await expect(page.getByRole("heading", { level: 2, name: fr.together.sections.bucket })).toBeVisible();
  });
});
