import { expect, test, type Browser, type Page } from "./fixtures";
import {
  CARD_CATEGORIES,
  MOODS,
  MOOD_NOTE_MAX,
  NEED_MAX,
} from "../../src/features/together/constants";
import {
  readCardsState,
  readConnectionDay,
} from "../../src/features/together/parse";
import {
  answerSchema,
  bucketItemSchema,
  checkInSchema,
  completionSchema,
  dayToTimestamp,
  drawSchema,
  locationSchema,
  placeQuerySchema,
} from "../../src/features/together/schemas";
import en from "../../src/i18n/dictionaries/en";
import fr from "../../src/i18n/dictionaries/fr";
import { credentials, partnerCredentials, signedOut } from "./credentials";

/**
 * Together: Daily Connection, Check In, conversation cards and the bucket
 * list. Input rules and the reading of the database functions run without a
 * browser. Who may see or change what (the answer reveal, own check-ins,
 * either partner on the bucket list, the shared card table) is enforced by
 * RLS and the functions, and was tested in a rolled-back transaction before
 * the migration (20261217120000_together.sql). The two-partner test below
 * removes everything it creates; it never answers Daily Connection, whose
 * answers can't be taken back.
 */

const ID = "3f8b1e9a-2c4d-4e6f-8a1b-9c0d2e3f4a5b";

/** Every leaf path of a dictionary branch, to compare the two languages. */
const paths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) =>
        paths(child, prefix ? `${prefix}.${key}` : key),
      )
    : [prefix];

test.describe("check in", () => {
  test("a mood is required, only the page's moods are accepted, blanks become null", () => {
    const parsed = checkInSchema.parse({
      mood: "loved",
      note: "  ",
      want: " time together ",
      need: "",
      wouldLike: null,
    });
    expect(parsed).toEqual({
      mood: "loved",
      note: null,
      want: "time together",
      need: null,
      wouldLike: null,
    });
    expect(
      checkInSchema.safeParse({
        mood: "okay",
        note: null,
        want: null,
        need: null,
        wouldLike: null,
      }).success,
    ).toBe(false);
    expect(
      checkInSchema.safeParse({
        mood: "calm",
        note: "x".repeat(MOOD_NOTE_MAX + 1),
        want: null,
        need: null,
        wouldLike: null,
      }).success,
    ).toBe(false);
    expect(
      checkInSchema.safeParse({
        mood: "calm",
        note: null,
        want: null,
        need: "x".repeat(NEED_MAX + 1),
        wouldLike: null,
      }).success,
    ).toBe(false);
  });

  test("every mood has a label in both languages", () => {
    for (const mood of MOODS) {
      expect(en.together.moods.labels[mood]).toBeTruthy();
      expect(fr.together.moods.labels[mood]).toBeTruthy();
    }
  });
});

test.describe("bucket list", () => {
  const base = {
    title: "x",
    description: null,
    category: null,
    targetDate: null,
    photo: "keep" as const,
  };

  test("a title is required and trimmed; categories and dates are real", () => {
    expect(
      bucketItemSchema.safeParse({ ...base, title: "   " }).error?.issues[0]
        .message,
    ).toBe("titleRequired");
    const parsed = bucketItemSchema.parse({
      ...base,
      title: " Lisbon by night ",
      description: "",
      category: "travel",
    });
    expect(parsed).toMatchObject({
      title: "Lisbon by night",
      description: null,
      category: "travel",
    });
    expect(
      bucketItemSchema.safeParse({ ...base, category: "shopping" }).success,
    ).toBe(false);
    expect(
      bucketItemSchema.safeParse({ ...base, targetDate: "2027-02-30" }).success,
    ).toBe(false);
  });

  test("a photo is kept, removed, or a fresh upload described by path and copies", () => {
    expect(
      bucketItemSchema.safeParse({ ...base, photo: "remove" }).success,
    ).toBe(true);
    expect(
      bucketItemSchema.safeParse({
        ...base,
        photo: {
          path: "a/b/c.jpg",
          derivatives: { thumb: "webp" },
          metadata: { width: 800, height: 600 },
        },
      }).success,
    ).toBe(true);
    expect(
      bucketItemSchema.safeParse({
        ...base,
        photo: { path: "", derivatives: {}, metadata: {} },
      }).success,
    ).toBe(false);
  });

  test("a completion day is real, not in the future, and stored at midday UTC", () => {
    expect(
      completionSchema.safeParse({ id: ID, completedOn: "2026-12-01" }).success,
    ).toBe(true);
    expect(
      completionSchema.safeParse({ id: ID, completedOn: null }).success,
    ).toBe(true);
    expect(
      completionSchema.safeParse({ id: ID, completedOn: "2999-01-01" }).success,
    ).toBe(false);
    expect(dayToTimestamp("2026-12-01")).toBe("2026-12-01T12:00:00.000Z");
  });
});

test.describe("daily connection", () => {
  test("an answer is words, a choice, or done; never nothing", () => {
    expect(
      answerSchema.safeParse({
        day: "2026-12-13",
        answer: " ",
        choice: null,
        done: false,
      }).success,
    ).toBe(false);
    expect(
      answerSchema.safeParse({
        day: "2026-12-13",
        answer: "Yes",
        choice: null,
        done: false,
      }).success,
    ).toBe(true);
    expect(
      answerSchema.safeParse({
        day: "2026-12-13",
        answer: null,
        choice: 1,
        done: false,
      }).success,
    ).toBe(true);
    expect(
      answerSchema.safeParse({
        day: "2026-12-13",
        answer: null,
        choice: 2,
        done: false,
      }).success,
    ).toBe(false);
    expect(
      answerSchema.safeParse({
        day: "2026-12-13",
        answer: null,
        choice: null,
        done: true,
      }).success,
    ).toBe(true);
  });

  test("a day from the database is read, and the partner's answer only when revealed", () => {
    const day = readConnectionDay({
      day: "2026-12-13",
      next_change_at: "2026-12-14T05:00:00+00:00",
      activity: {
        id: ID,
        kind: "would_you_rather",
        response: "choice",
        prompt: {
          en: "Would you rather a or b?",
          fr: "Préféreriez-vous a ou b ?",
        },
        options: [
          { en: "A", fr: "A" },
          { en: "B", fr: "B" },
        ],
      },
      mine: null,
      partner: {
        user_id: ID,
        revealed: false,
        answer: null,
        choice: null,
        done_at: null,
        updated_at: "2026-12-13T10:00:00Z",
      },
    });
    expect(day?.partner).toMatchObject({ revealed: false, choice: null });
    expect(day?.activity.options).toHaveLength(2);
    expect(readConnectionDay({ day: "2026-12-13" })).toBeNull();
  });
});

test.describe("conversation cards", () => {
  test("draws name a real deck, and the table is read as stored", () => {
    expect(drawSchema.safeParse({ category: "fun", from: null }).success).toBe(
      true,
    );
    expect(
      drawSchema.safeParse({ category: "gossip", from: null }).success,
    ).toBe(false);
    const state = readCardsState({
      table: {
        card: { id: ID, category: "deep", prompt: { en: "Q?", fr: "Q ?" } },
        category: null,
        flipped: true,
        drawn_by: ID,
      },
      favourites: [
        {
          id: ID,
          category: "deep",
          prompt: { en: "Q?", fr: "Q ?" },
          saved_by: ID,
          saved_at: "2026-12-13T10:00:00Z",
        },
      ],
    });
    expect(state?.table).toMatchObject({ flipped: true, drawnBy: ID });
    expect(state?.favourites[0].savedBy).toBe(ID);
    // An empty table (never drawn) reads as one.
    expect(
      readCardsState({ table: null, favourites: [] })?.table.card,
    ).toBeNull();
  });

  test("every deck has a name in both languages", () => {
    for (const category of CARD_CATEGORIES) {
      expect(en.together.cards.categories[category]).toBeTruthy();
      expect(fr.together.cards.categories[category]).toBeTruthy();
    }
  });
});

test.describe("distance", () => {
  test("searches are short and locations carry a valid time zone", () => {
    expect(placeQuerySchema.safeParse("a").success).toBe(false);
    const place = {
      label: "Paris",
      latitude: 48.85,
      longitude: 2.35,
      sharing: true,
    };
    expect(
      locationSchema.safeParse({ ...place, timezone: "Europe/Paris" }).success,
    ).toBe(true);
    expect(
      locationSchema.safeParse({ ...place, timezone: "Mars/Olympus" }).success,
    ).toBe(false);
  });
});

test.describe("labels", () => {
  test("English and French cover the same Together strings", () => {
    expect(paths(fr.together).sort()).toEqual(paths(en.together).sort());
  });

  test("French typography: no space before ? ! : ; without a non-breaking one", () => {
    for (const path of paths(fr.together)) {
      const value = path
        .split(".")
        .reduce<unknown>(
          (node, key) => (node as Record<string, unknown>)[key],
          fr.together,
        );
      expect(String(value), path).not.toMatch(/ [?!:;]/);
    }
  });
});

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("Together and its histories require a session", async ({ page }) => {
    await page.goto("/fr/together");
    await expect(page).toHaveURL(/\/fr\/sign-in\?next=%2Ffr%2Ftogether$/);
    await page.goto("/en/together/check-ins");
    await expect(page).toHaveURL(/\/en\/sign-in/);
  });
});

test.describe("signed in", () => {
  test.skip(!credentials, "needs E2E_EMAIL and E2E_PASSWORD in .env.local");

  test("the four experiences, the distance and the descriptions behind the titles", async ({
    page,
  }) => {
    await page.goto("/en/together");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Together",
    );
    for (const name of Object.values(en.together.sections)) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    // What each part is about shows only when its title is tapped.
    const title = page.getByRole("button", { name: en.together.sections.cards, exact: true });
    const about = page.getByText(en.together.cards.intro);
    await expect(about).toHaveCount(0);
    await title.click();
    await expect(about).toBeVisible();
    await title.click();
    await expect(about).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /^(Your city|Choose my city)$/ }),
    ).toBeVisible();
    // Today's activity is on the page, with a way back to earlier days.
    await expect(page.locator("#connection h3")).toBeVisible();
    await expect(
      page.getByRole("link", { name: en.together.connection.historyLink }),
    ).toBeVisible();
  });

  test("in French", async ({ page }) => {
    await page.goto("/fr/together");
    for (const name of Object.values(fr.together.sections)) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    await expect(
      page.getByRole("radio", { name: fr.together.cards.all }),
    ).toBeVisible();
  });

  test("the histories open", async ({ page }) => {
    await page.goto("/en/together/connection");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      /Earlier days/i,
    );
    await page.goto("/fr/together/check-ins");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      /Nouvelles/i,
    );
  });
});

/* ------------------------------------------------------------ both of you */

async function signIn(
  browser: Browser,
  account: { email: string; password: string },
): Promise<Page> {
  const context = await browser.newContext({
    storageState: signedOut,
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/(en|fr)$/);
  return page;
}

/**
 * Opens Together, then gives its Realtime channels time to join: a change
 * made in the second before the page listens only shows at its next refresh.
 * (Playwright can't see the Realtime socket to wait on the join itself.)
 */
async function openTogether(page: Page) {
  await page.goto("/en/together");
  await expect(
    page.getByRole("heading", { level: 2, name: en.together.sections.bucket }),
  ).toBeVisible();
  await page.waitForTimeout(3_000);
}

/** The page is aria-hidden until a closing dialog has gone. */
const dialogGone = (page: Page) =>
  expect(page.getByRole("dialog")).toBeHidden();

test.describe("both partners", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(
    !credentials || !partnerCredentials,
    "needs both test accounts in .env.local",
  );

  test("check-ins, the bucket list and the card table are shared live", async ({
    browser,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "one run at a time on the shared space",
    );
    test.setTimeout(180_000);
    const a = await signIn(browser, credentials!);
    const b = await signIn(browser, partnerCredentials!);
    await Promise.all([openTogether(a), openTogether(b)]);
    const stamp = Date.now();
    const need = `Reassurance ${stamp}`;
    const title = `Test trip ${stamp}`;
    const renamed = `${title}, renamed`;
    const tb = en.together.bucket;
    let savedText: string | null = null;

    try {
      // Check in: A shares a mood and a need; B's card shows it without a reload.
      await a
        .getByRole("button", { name: /^(Check in|Check in again)$/ })
        .and(a.locator(":not([aria-expanded])"))
        .click();
      const sheet = a.getByRole("dialog");
      await sheet
        .getByRole("radio", { name: en.together.moods.labels.loved })
        .click();
      await sheet
        .getByRole("textbox", { name: en.together.checkIn.needs.need.label })
        .fill(need);
      await sheet
        .getByRole("button", { name: en.together.checkIn.save })
        .click();
      await dialogGone(a);
      await expect(b.getByText(need)).toBeVisible({ timeout: 15_000 });

      // Bucket list: A adds; B sees it, renames it and marks it done; A sees all of it.
      await a.getByRole("button", { name: tb.add }).click();
      const add = a.getByRole("dialog");
      await add.getByLabel(tb.titleLabel).fill(title);
      await add.getByLabel(tb.categoryLabel).selectOption("travel");
      await add.getByRole("button", { name: tb.save }).click();
      await dialogGone(a);
      await expect(
        b.getByRole("heading", { level: 4, name: title }),
      ).toBeVisible({ timeout: 15_000 });
      await b.getByRole("button", { name: `Change “${title}”` }).click();
      const edit = b.getByRole("dialog");
      await edit.getByLabel(tb.titleLabel).fill(renamed);
      await edit.getByRole("button", { name: tb.saveChanges }).click();
      await dialogGone(b);
      const ticket = b
        .getByRole("listitem")
        .filter({ has: b.getByRole("heading", { level: 4, name: renamed }) });
      await ticket.getByRole("button", { name: tb.markDone }).click();
      await b
        .getByRole("dialog")
        .getByRole("button", { name: tb.doneConfirm })
        .click();
      await dialogGone(b);
      const done = a.locator("section[aria-labelledby=bucket-done]");
      await expect(
        done.getByRole("heading", { level: 4, name: renamed }),
      ).toBeVisible({ timeout: 15_000 });
      // Done stays done after a reload.
      await a.reload();
      await expect(
        done.getByRole("heading", { level: 4, name: renamed }),
      ).toBeVisible();

      // Cards: A draws; B sees a card face down and turns it; both read the same question.
      const tc = en.together.cards;
      await a
        .getByRole("button", { name: /^(Draw a card|Draw another)$/ })
        .first()
        .click();
      await expect(b.getByRole("button", { name: tc.flip })).toBeVisible({
        timeout: 15_000,
      });
      await b.getByRole("button", { name: tc.flip }).click();
      const question = a.locator("#conversation-card-question");
      await expect(a.getByRole("button", { name: tc.saveLabel })).toBeVisible({
        timeout: 15_000,
      });
      const text = (await question.textContent())?.trim() ?? "";
      expect(text.length).toBeGreaterThan(5);
      await expect(b.locator("#conversation-card-question")).toHaveText(text);
      // A saves it for both; B finds it in the saved questions.
      await a.getByRole("button", { name: tc.saveLabel }).click();
      savedText = text;
      const saved = b.locator("section[aria-labelledby=cards-saved]");
      await expect(saved.getByText(text)).toBeVisible({ timeout: 15_000 });
      await openTogether(b);
      await expect(saved.getByText(text)).toBeVisible();
      await saved
        .getByRole("button", { name: `${tc.remove}: ${text}` })
        .click();
      await expect(saved.getByText(text)).toHaveCount(0);
      savedText = null;
    } finally {
      // The sections stream in: wait for what the test made before counting it.
      const settle = (page: Page, text: string) =>
        page
          .getByText(text, { exact: true })
          .first()
          .waitFor({ timeout: 10_000 })
          .catch(() => undefined);
      if (savedText) {
        await a.goto("/en/together");
        await settle(a, savedText);
        const remove = a
          .locator("section[aria-labelledby=cards-saved]")
          .getByRole("button", {
            name: `${en.together.cards.remove}: ${savedText}`,
          });
        if (await remove.count()) await remove.click();
      }
      // Take out what the test made: the item (from either list) and A's check-in.
      for (const name of [renamed, title]) {
        await a.goto("/en/together");
        await settle(a, name);
        const change = a.getByRole("button", { name: `Change “${name}”` });
        const snapshot = a
          .getByRole("listitem")
          .filter({ has: a.getByRole("heading", { level: 4, name }) });
        if (await change.count()) await change.click();
        else if (await snapshot.count())
          await snapshot.getByRole("button", { name: tb.edit }).click();
        else continue;
        await a
          .getByRole("dialog")
          .getByRole("button", { name: tb.delete })
          .click();
        await a
          .getByRole("dialog")
          .getByRole("button", { name: tb.removeConfirm })
          .click();
        await dialogGone(a);
      }
      await a.goto("/en/together/check-ins");
      await settle(a, need);
      const mine = a.getByRole("listitem").filter({ hasText: need });
      if (await mine.count()) {
        await mine
          .getByRole("button", { name: en.together.checkIn.deleteLabel })
          .click();
        await a
          .getByRole("dialog")
          .getByRole("button", { name: en.together.checkIn.deleteConfirm })
          .click();
        await dialogGone(a);
        await expect(mine).toHaveCount(0);
      }
      await a.context().close();
      await b.context().close();
    }
  });
});
