import { expect, test } from "@playwright/test";
import {
  GENERAL_CATEGORIES,
  OPEN_WHEN_CATEGORIES,
  categoriesFor,
  isCategoryFor,
} from "../../src/features/letters/constants";
import { letterLabel, toLocalInput } from "../../src/features/letters/format";
import { parseLetter, plainText, toggleQuote, toggleWrap } from "../../src/features/letters/markup";
import { saveLetterSchema } from "../../src/features/letters/schemas";
import { letterPhase, planDelivery } from "../../src/features/letters/state";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, signedOut } from "./credentials";

/**
 * Letters. The state and formatting rules run without a browser; who may see
 * what is enforced by RLS and covered by the rolled-back database test in
 * docs/PROPOSED_MIGRATIONS.md (M-24). Nothing here writes data.
 */

const NOW = Date.parse("2026-12-10T12:00:00Z");
const hours = (n: number) => new Date(NOW + n * 3_600_000).toISOString();
const ID = "3f8b1e9a-2c4d-4e6f-8a1b-9c0d2e3f4a5b";

test.describe("formatting", () => {
  test("paragraphs, line breaks, bold, italic and quotations", () => {
    const blocks = parseLetter("Dear **you**,\nmy *love*.\n\n> I'll come back\n> soon\n\n\nAlways");
    expect(blocks.map((block) => block.kind)).toEqual(["paragraph", "quote", "paragraph"]);
    expect(blocks[0].lines).toEqual([
      [{ text: "Dear " }, { text: "you", bold: true }, { text: "," }],
      [{ text: "my " }, { text: "love", italic: true }, { text: "." }],
    ]);
    expect(blocks[1].lines).toEqual([[{ text: "I'll come back" }], [{ text: "soon" }]]);
  });

  test("nothing else is interpreted, HTML included", () => {
    const blocks = parseLetter("<b>hi</b> 2 * 3 * 4 and a lone *");
    expect(blocks[0].lines[0].map((part) => part.text).join("")).toBe("<b>hi</b> 2 * 3 * 4 and a lone *");
    expect(blocks[0].lines[0].every((part) => !part.bold)).toBe(true);
  });

  test("plain text drops the marks only", () => {
    expect(plainText("**Hi** *there*\n\n> quoted")).toBe("Hi there\n\nquoted");
  });

  test("toolbar wraps and unwraps the selection", () => {
    const value = "I miss you";
    const bold = toggleWrap({ value, start: 2, end: 6 }, "**");
    expect(bold).toEqual({ value: "I **miss** you", start: 4, end: 8 });
    expect(toggleWrap(bold, "**")).toEqual({ value, start: 2, end: 6 });
    // Italic inside bold doesn't unwrap the bold.
    expect(toggleWrap(bold, "*").value).toBe("I ***miss*** you");
  });

  test("toolbar turns lines into a quotation and back", () => {
    const value = "one\ntwo\nthree";
    const quoted = toggleQuote({ value, start: 4, end: 9 });
    expect(quoted.value).toBe("one\n> two\n> three");
    expect(toggleQuote({ ...quoted, start: 5, end: 5 }).value).toBe("one\ntwo\n> three");
  });
});

test.describe("letter states", () => {
  test("phase follows status, publish_at and unlock_at", () => {
    expect(letterPhase({ status: "draft", publishAt: hours(-1), unlockAt: null }, NOW)).toBe("draft");
    expect(letterPhase({ status: "scheduled", publishAt: hours(2), unlockAt: null }, NOW)).toBe("scheduled");
    // A scheduled letter whose time has come has arrived, without any job flipping its status.
    expect(letterPhase({ status: "scheduled", publishAt: hours(-2), unlockAt: null }, NOW)).toBe("open");
    expect(letterPhase({ status: "published", publishAt: hours(-2), unlockAt: hours(5) }, NOW)).toBe("locked");
    expect(letterPhase({ status: "published", publishAt: hours(-2), unlockAt: hours(-1) }, NOW)).toBe("open");
    expect(letterPhase({ status: "archived", publishAt: hours(-2), unlockAt: null }, NOW)).toBe("archived");
  });

  const base = { type: "personalized" as const, publishAt: null, unlockAt: null };

  test("sending now publishes now; a future time schedules", () => {
    expect(planDelivery({ ...base, intent: "send" }, null, NOW)).toEqual({
      status: "published",
      publishAt: hours(0),
      unlockAt: null,
    });
    expect(planDelivery({ ...base, intent: "send", publishAt: hours(24) }, null, NOW)).toMatchObject({
      status: "scheduled",
      publishAt: hours(24),
    });
    // A time in the past or within the grace minute means now.
    expect(planDelivery({ ...base, intent: "send", publishAt: hours(-3) }, null, NOW)).toMatchObject({
      status: "published",
      publishAt: hours(0),
    });
  });

  test("a letter for a future day must unlock after it arrives", () => {
    const future = { ...base, type: "scheduled" as const, intent: "send" as const };
    expect(planDelivery(future, null, NOW)).toBe("unlockRequired");
    expect(planDelivery({ ...future, unlockAt: hours(-1) }, null, NOW)).toBe("unlockBeforeDelivery");
    expect(planDelivery({ ...future, publishAt: hours(48), unlockAt: hours(24) }, null, NOW)).toBe(
      "unlockBeforeDelivery",
    );
    expect(planDelivery({ ...future, unlockAt: hours(72) }, null, NOW)).toEqual({
      status: "published",
      publishAt: hours(0),
      unlockAt: hours(72),
    });
  });

  test("other kinds are never locked", () => {
    expect(planDelivery({ ...base, intent: "send", unlockAt: hours(10) }, null, NOW)).toMatchObject({ unlockAt: null });
  });

  test("editing a letter that has arrived keeps its arrival time", () => {
    const arrived = { publishAt: hours(-48), arrived: true };
    expect(planDelivery({ ...base, intent: "send", publishAt: hours(24) }, arrived, NOW)).toEqual({
      status: "published",
      publishAt: hours(-48),
      unlockAt: null,
    });
  });

  test("drafts keep the chosen times but deliver nothing", () => {
    expect(planDelivery({ ...base, intent: "draft", publishAt: hours(24) }, null, NOW)).toEqual({
      status: "draft",
      publishAt: hours(24),
      unlockAt: null,
    });
  });
});

test.describe("input rules", () => {
  const valid = {
    id: null,
    intent: "send" as const,
    type: "open_when" as const,
    category: "miss_me",
    publishAt: null,
    unlockAt: null,
    sourceLocale: "en" as const,
    title: " Hi ",
    body: "Words\n\n",
    translation: null,
  };

  test("valid input is trimmed at the edges only", () => {
    const parsed = saveLetterSchema.parse(valid);
    expect(parsed.title).toBe("Hi");
    expect(parsed.body).toBe("Words");
  });

  test("occasions must belong to the kind", () => {
    expect(saveLetterSchema.safeParse({ ...valid, category: "love" }).success).toBe(false);
    expect(saveLetterSchema.safeParse({ ...valid, type: "personalized", category: "love" }).success).toBe(true);
    expect(saveLetterSchema.safeParse({ ...valid, category: "Drop table" }).success).toBe(false);
    for (const key of OPEN_WHEN_CATEGORIES) expect(isCategoryFor("open_when", key)).toBe(true);
    for (const key of GENERAL_CATEGORIES) expect(categoriesFor("note")).toContain(key);
  });

  test("notes stay short and ids are uuids", () => {
    expect(saveLetterSchema.safeParse({ ...valid, type: "note", category: null, body: "x".repeat(1201) }).success).toBe(
      false,
    );
    expect(saveLetterSchema.safeParse({ ...valid, id: "not-a-uuid" }).success).toBe(false);
    expect(saveLetterSchema.safeParse({ ...valid, id: ID }).success).toBe(true);
  });

  test("category keys fit the database format check", () => {
    for (const key of [...GENERAL_CATEGORIES, ...OPEN_WHEN_CATEGORIES]) expect(key).toMatch(/^[a-z][a-z_]{0,39}$/);
  });
});

test.describe("labels", () => {
  test("a locked letter is named by its occasion or kind, never by hidden words", () => {
    expect(letterLabel(en.letters, { title: null, type: "scheduled", category: "celebration" })).toBe("Celebration");
    expect(letterLabel(fr.letters, { title: null, type: "scheduled", category: null })).toBe("Pour un jour à venir");
    expect(letterLabel(en.letters, { title: "For Lyon", type: "personalized", category: "love" })).toBe("For Lyon");
  });

  test("every kind and occasion is translated in both languages", () => {
    for (const dictionary of [en, fr]) {
      for (const key of [...GENERAL_CATEGORIES, ...OPEN_WHEN_CATEGORIES])
        expect(dictionary.letters.categories[key]).toBeTruthy();
    }
  });

  test("datetime inputs show the wall-clock time of the chosen zone", () => {
    expect(toLocalInput("2026-12-24T08:00:00Z", "Europe/Paris")).toBe("2026-12-24T09:00");
    expect(toLocalInput("2026-12-24T08:00:00Z", "America/Toronto")).toBe("2026-12-24T03:00");
    expect(toLocalInput(null, "UTC")).toBe("");
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("letter pages require a session", async ({ page }) => {
    await page.goto(`/en/letters/${ID}`);
    await expect(page).toHaveURL(/\/en\/sign-in\?next=/);
    await page.goto("/fr/letters/new");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Fletters%2Fnew$/);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("the letterbox shows its three views", async ({ page }) => {
    await page.goto("/en/letters");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Letters");
    const views = page.getByRole("navigation", { name: "Letters" });
    await expect(views.getByRole("link", { name: /For you/ })).toHaveAttribute("aria-current", "page");
    await views.getByRole("link", { name: /Drafts/ }).click();
    await expect(page).toHaveURL(/view=drafts$/);
  });

  test("a letter that doesn't exist, or isn't yours to see, is not found", async ({ page }) => {
    // The page streams inside a loading boundary, so the status is already 200
    // when it finds nothing; what matters is that nothing is shown.
    for (const path of [`/en/letters/${ID}`, `/en/letters/${ID}/edit`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.errors.notFoundTitle);
    }
  });

  test("the composer offers every kind and requires an occasion for open-when", async ({ page }) => {
    await page.goto("/fr/letters/new");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Une nouvelle lettre");
    await page.getByText("À ouvrir quand…", { exact: true }).click();
    await expect(page.getByRole("combobox", { name: "À ouvrir quand…" })).toHaveAttribute("required", "");
  });
});
