import { expect, test } from "@playwright/test";
import { LABEL_MAX, LABEL_SUGGESTIONS, MAX_PRESENTS, NOTE_MAX } from "../../src/features/surprises/constants";
import { untilText } from "../../src/features/surprises/format";
import { presentSchema, textItemSchema } from "../../src/features/surprises/schemas";
import { experienceOpen, nextChange, presentPhase } from "../../src/features/surprises/state";
import { AVAILABLE_OCCASIONS, isWrappingFor, nextWrapping } from "../../src/features/surprises/themes/catalog";
import {
  DESKTOP,
  MOBILE,
  placement,
  slotsAreDisjoint,
  tagsHaveRoom,
} from "../../src/features/surprises/themes/christmas/layout";
import { SHAPE_HEIGHT } from "../../src/features/surprises/themes/christmas/present-art";
import { CHRISTMAS_WRAPPINGS } from "../../src/features/surprises/themes/christmas/wrappings";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/**
 * Surprises. Timing, input rules and the scene's layout run without a
 * browser. Who may see what (drafts, locked presents, hidden media) and that
 * only the owner may change anything is enforced by RLS and covered by the
 * rolled-back database test in docs/PROPOSED_MIGRATIONS.md (M-26). Nothing
 * here writes data.
 */

const ID = "3f8b1e9a-2c4d-4e6f-8a1b-9c0d2e3f4a5b";
const NOW = Date.parse("2026-12-20T10:00:00Z");
const DAY = 86_400_000;
const at = (offset: number) => new Date(NOW + offset).toISOString();

const paths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) => paths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

test.describe("timing", () => {
  test("a present is a draft, waiting, locked or open, as the database decides", () => {
    expect(presentPhase({ status: "draft", publishAt: at(-DAY), revealAt: null }, NOW)).toBe("draft");
    expect(presentPhase({ status: "published", publishAt: at(DAY), revealAt: null }, NOW)).toBe("waiting");
    expect(presentPhase({ status: "published", publishAt: at(-DAY), revealAt: at(5 * DAY) }, NOW)).toBe("locked");
    expect(presentPhase({ status: "published", publishAt: at(-DAY), revealAt: at(-1) }, NOW)).toBe("open");
    expect(presentPhase({ status: "published", publishAt: at(0), revealAt: null }, NOW)).toBe("open");
  });

  test("the experience opens at its publish time, and only once it is ready", () => {
    expect(experienceOpen({ status: "published", publishAt: at(0) }, NOW)).toBe(true);
    expect(experienceOpen({ status: "published", publishAt: at(1) }, NOW)).toBe(false);
    expect(experienceOpen({ status: "draft", publishAt: at(-DAY) }, NOW)).toBe(false);
  });

  test("the page refreshes at the next appearance or unlock, never at a past one", () => {
    expect(nextChange([at(-DAY), null, at(3 * DAY), at(DAY)], NOW)).toBe(NOW + DAY);
    expect(nextChange([at(-DAY), null], NOW)).toBeNull();
  });

  test("the wait is said in days, then hours, then minutes, in both languages", () => {
    expect(untilText(at(5 * DAY), NOW, "en")).toBe("in 5 days");
    expect(untilText(at(5 * 3_600_000), NOW, "fr")).toBe("dans 5 heures");
    expect(untilText(at(20_000), NOW, "en")).toBe("in 1 minute");
  });
});

test.describe("input", () => {
  const present = {
    id: ID,
    title: "Lyon",
    label: "",
    wrapping: "gold_foil",
    ready: true,
    appearAt: "2026-12-24T18:00:00+01:00",
    unlockAt: "2026-12-25T08:00:00+01:00",
  };

  test("a present needs a title, its tag is short and blank tags are dropped", () => {
    expect(presentSchema.parse(present).label).toBeNull();
    expect(presentSchema.safeParse({ ...present, title: "  " }).error?.issues[0].message).toBe("titleRequired");
    expect(presentSchema.safeParse({ ...present, label: "x".repeat(LABEL_MAX + 1) }).success).toBe(false);
  });

  test("a present cannot unlock before it appears", () => {
    const early = presentSchema.safeParse({ ...present, unlockAt: "2026-12-24T09:00:00+01:00" });
    expect(early.error?.issues[0].message).toBe("unlockBeforeAppear");
    expect(presentSchema.safeParse({ ...present, appearAt: null }).success).toBe(true);
  });

  test("wrappings follow the database's format; notes are short, letters may be long", () => {
    expect(presentSchema.safeParse({ ...present, wrapping: "Gold Foil" }).success).toBe(false);
    expect(textItemSchema.safeParse({ kind: "note", text: "x".repeat(NOTE_MAX + 1) }).success).toBe(false);
    expect(textItemSchema.safeParse({ kind: "letter", text: "x".repeat(NOTE_MAX + 1) }).success).toBe(true);
    expect(textItemSchema.safeParse({ kind: "note", text: "   " }).error?.issues[0].message).toBe("textRequired");
  });
});

test.describe("themes", () => {
  test("Christmas can be prepared and its wrappings fit the database check", () => {
    expect(AVAILABLE_OCCASIONS).toContain("christmas");
    for (const wrapping of CHRISTMAS_WRAPPINGS) {
      expect(wrapping).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
      expect(isWrappingFor("christmas", wrapping)).toBe(true);
    }
    expect(isWrappingFor("birthday", "gold_foil")).toBe(false);
    expect(nextWrapping("christmas", 0)).not.toBe(nextWrapping("christmas", 1));
  });

  for (const [name, composition] of [
    ["wide", DESKTOP],
    ["portrait", MOBILE],
  ] as const) {
    test(`the ${name} scene has a place for every present, and no two overlap`, () => {
      expect(composition.slots).toHaveLength(MAX_PRESENTS);
      expect(slotsAreDisjoint(composition)).toBe(true);
      for (const slot of composition.slots) {
        const box = placement(composition, slot);
        expect(parseFloat(box.left)).toBeGreaterThanOrEqual(0);
        expect(parseFloat(box.left) + parseFloat(box.width)).toBeLessThanOrEqual(100);
        expect(parseFloat(box.top)).toBeGreaterThanOrEqual(0);
        expect(slot.bottom).toBeLessThanOrEqual(composition.height);
      }
    });
  }

  test("on a phone, each tag has room before the next present's tag", () => {
    expect(tagsHaveRoom(MOBILE)).toBe(true);
  });

  test("presents stay big enough to tap on a small phone", () => {
    // The portrait scene at 360 px wide (its narrowest).
    const scale = 360 / MOBILE.width;
    for (const slot of MOBILE.slots) {
      expect(slot.width * scale).toBeGreaterThanOrEqual(44);
      expect(((slot.width * SHAPE_HEIGHT[slot.shape]) / 100) * scale).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("labels", () => {
  test("English and French cover the same Surprises strings", () => {
    expect(paths(fr.surprises).sort()).toEqual(paths(en.surprises).sort());
    for (const key of LABEL_SUGGESTIONS) {
      expect(en.surprises.labels[key].length).toBeLessThanOrEqual(LABEL_MAX);
      expect(fr.surprises.labels[key].length).toBeLessThanOrEqual(LABEL_MAX);
    }
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("Surprises and the workshop require a session", async ({ page }) => {
    await page.goto("/fr/surprises");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Fsurprises$/);
    await page.goto("/en/surprises/manage");
    await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Fsurprises%2Fmanage$/);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("the page shows the scene or an empty state, never an error", async ({ page }) => {
    await page.goto("/en/surprises");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
    await expect(heading).not.toHaveText(en.errors.title);
  });

  test("the workshop is the owner's, and anyone else finds nothing there", async ({ page }) => {
    await page.goto("/en/surprises/manage");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      new RegExp(`^(${en.surprises.workshop.title}|${en.errors.notFoundTitle})$`),
    );
  });
});
