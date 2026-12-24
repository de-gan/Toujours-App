import { expect, test } from "@playwright/test";
import { waveformPeaks } from "../../src/features/media/client/prepare";
import { sniffMime } from "../../src/features/media/sniff";
import { LABEL_MAX, LABEL_SUGGESTIONS, LETTER_MAX, MAX_PRESENTS } from "../../src/features/surprises/constants";
import { draftFromContent, emptyDraft, validateDraft } from "../../src/features/surprises/experiences/draft";
import { localChecker } from "../../src/features/surprises/experiences/local";
import {
  clearedFraction,
  clock,
  puzzleGrid,
  randomIndex,
  segmentAt,
  shuffled,
  slotAt,
  wheelTarget,
} from "../../src/features/surprises/experiences/play";
import {
  contentSchema,
  mediaRule,
  normalizeAnswer,
  PRESENT_TYPES,
  type ContentInput,
} from "../../src/features/surprises/experiences/schemas";
import { untilText } from "../../src/features/surprises/format";
import { answerSchema, mediaChangeSchema, presentSchema } from "../../src/features/surprises/schemas";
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
 * Surprises. Timing, input rules, the nine kinds of present, the games'
 * arithmetic and the scene's layout run without a browser; every kind is
 * then played on the design page (development only, in memory). Who may see
 * what (drafts, locked presents, hidden media, the answers) and that only
 * the owner may change anything is enforced by RLS and covered by the
 * rolled-back database tests (docs/PROPOSED_MIGRATIONS.md M-26, and the
 * present-experiences migration's). Only the owner's test at the end writes
 * data, and it deletes what it made.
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

  test("wrappings follow the database's format", () => {
    expect(presentSchema.safeParse({ ...present, wrapping: "Gold Foil" }).success).toBe(false);
  });

  test("a media change names an upload in full, or keeps or removes", () => {
    expect(mediaChangeSchema.safeParse({ action: "keep" }).success).toBe(true);
    expect(mediaChangeSchema.safeParse({ action: "upload", path: "a/b/c.mp3", kind: "audio", derivatives: {}, metadata: { duration: 12.5 } }).success).toBe(true);
    expect(mediaChangeSchema.safeParse({ action: "upload", path: "a/b/c.mp3", kind: "song", derivatives: {}, metadata: {} }).success).toBe(false);
  });

  test("a guess names its item and stays short", () => {
    expect(answerSchema.safeParse({ type: "quiz", itemId: ID, question: 0, option: 1 }).success).toBe(true);
    expect(answerSchema.safeParse({ type: "typed", itemId: ID, question: 0, answer: "Paris" }).success).toBe(true);
    expect(answerSchema.safeParse({ type: "typed", itemId: ID, question: 0, answer: " " }).success).toBe(false);
    expect(answerSchema.safeParse({ type: "typed", itemId: ID, question: 0, answer: "x".repeat(201) }).success).toBe(false);
    expect(answerSchema.safeParse({ type: "mystery", itemId: ID, answer: "  " }).success).toBe(false);
    expect(answerSchema.safeParse({ type: "mystery", itemId: "nope", answer: "Paris" }).success).toBe(false);
  });
});

/** One complete example of each kind, as the editor would send it. */
const SAMPLES: Record<(typeof PRESENT_TYPES)[number], ContentInput> = {
  letter: { type: "letter", config: { date: "2026-12-24", body: "Dear you,\n\n**Always**, *always*." } },
  photo: { type: "photo", config: { caption: "Lyon", date: null, style: "postcard" } },
  media: { type: "media", config: { kind: "audio", description: null, peaks: [0.2, 1, 0.5] } },
  quiz: {
    type: "quiz",
    config: {
      intro: null,
      questions: [
        { prompt: "Where?", format: "choice", options: ["Lyon", "Paris", "Nice"] },
        { prompt: "By train?", format: "truefalse", options: [] },
        { prompt: "Which city?", format: "typed", options: [] },
      ],
      ending: "Well done",
    },
    secret: {
      answers: [
        { correct: 2, explanation: "The sea" },
        { correct: 0, explanation: null },
        { correct: 0, accepted: ["Nice", "Nizza"], explanation: null },
      ],
    },
  },
  puzzle: { type: "puzzle", config: { difficulty: "hard", message: null } },
  scratch: { type: "scratch", config: { content: "message", message: "Dinner, Friday", caption: null } },
  wheel: { type: "wheel", config: { segments: [{ label: "A", result: "Picnic" }, { label: "B", result: "Cinema" }], ending: null } },
  mystery: {
    type: "mystery",
    config: { intro: null, clues: [{ text: "Canals", hint: "Not Venice" }], prompt: "Where?" },
    secret: { answers: ["Amsterdam", "AMS"], caseSensitive: false, reveal: "Amsterdam in April" },
  },
  lesson: {
    type: "lesson",
    config: {
      lesson: "Once upon a time.\n\nA second paragraph, with **bold** words.",
      questions: [{ prompt: "Once when?", format: "truefalse", options: [] }],
      closing: "The end",
    },
    secret: { answers: [{ correct: 0, explanation: null }] },
  },
};

test.describe("kinds of present", () => {
  test("each of the nine kinds has a complete example that validates", () => {
    for (const type of PRESENT_TYPES) {
      const parsed = contentSchema.safeParse(SAMPLES[type]);
      expect(parsed.success, `${type}: ${parsed.error?.message}`).toBe(true);
    }
  });

  test("each kind's required parts are required", () => {
    const fail = (input: unknown) => contentSchema.safeParse(input).success;
    expect(fail({ type: "letter", config: { date: null, body: "   " } })).toBe(false);
    expect(fail({ type: "letter", config: { date: "2026-02-30", body: "Hi" } })).toBe(false);
    expect(fail({ type: "letter", config: { date: null, body: "x".repeat(LETTER_MAX + 1) } })).toBe(false);
    expect(fail({ type: "quiz", config: { intro: null, questions: [], ending: null }, secret: { answers: [] } })).toBe(false);
    // A choice needs two options, and the right answer must be one of them.
    const quiz = SAMPLES.quiz as Extract<ContentInput, { type: "quiz" }>;
    expect(fail({ ...quiz, config: { ...quiz.config, questions: [{ prompt: "?", format: "choice", options: ["Only"] }] }, secret: { answers: [{ correct: 0 }] } })).toBe(false);
    expect(fail({ ...quiz, secret: { answers: [{ correct: 3 }, { correct: 0 }] } })).toBe(false);
    expect(fail({ ...quiz, secret: { answers: [{ correct: 0 }, { correct: 2 }] } })).toBe(false);
    expect(fail({ ...quiz, secret: { answers: [{ correct: 0 }] } })).toBe(false);
    // A typed question needs an accepted answer, and has no options; only typed questions have accepted answers.
    const [q1, q2, q3] = quiz.secret.answers;
    expect(fail({ ...quiz, secret: { answers: [q1, q2, { correct: 0, accepted: [], explanation: null }] } })).toBe(false);
    expect(fail({ ...quiz, secret: { answers: [q1, q2, { correct: 0, explanation: null }] } })).toBe(false);
    expect(fail({ ...quiz, secret: { answers: [q1, q2, { correct: 0, accepted: ["  "], explanation: null }] } })).toBe(false);
    expect(fail({ ...quiz, secret: { answers: [q1, { ...q2, accepted: ["True"] }, q3] } })).toBe(false);
    expect(
      fail({
        ...quiz,
        config: { ...quiz.config, questions: quiz.config.questions.map((q, i) => (i === 2 ? { ...q, options: ["Nice"] } : q)) },
      }),
    ).toBe(false);
    expect(fail({ type: "scratch", config: { content: "message", message: "", caption: null } })).toBe(false);
    expect(fail({ type: "scratch", config: { content: "photo", message: "", caption: null } })).toBe(true);
    expect(fail({ type: "wheel", config: { segments: [{ label: "A", result: "B" }], ending: null } })).toBe(false);
    expect(fail({ type: "mystery", config: { intro: null, clues: [{ text: "x", hint: null }], prompt: null }, secret: { answers: [], caseSensitive: false, reveal: "x" } })).toBe(false);
    // A lesson needs its message, a question and its closing words; its answers are checked like a quiz's.
    const lesson = SAMPLES.lesson as Extract<ContentInput, { type: "lesson" }>;
    expect(fail({ ...lesson, config: { ...lesson.config, lesson: "  " } })).toBe(false);
    expect(fail({ ...lesson, config: { ...lesson.config, closing: "" } })).toBe(false);
    expect(fail({ ...lesson, config: { ...lesson.config, questions: [] }, secret: { answers: [] } })).toBe(false);
    expect(fail({ ...lesson, secret: { answers: [{ correct: 2 }] } })).toBe(false);
    expect(fail({ ...lesson, secret: { answers: [] } })).toBe(false);
    expect(fail({ type: "fortune", config: { fortunes: ["Soon."], ending: null } })).toBe(false);
    expect(fail({ type: "note", config: {} })).toBe(false);
  });

  test("each kind asks for the media it shows, and no other", () => {
    expect(mediaRule({ type: "photo", config: { caption: null, date: null, style: "frame" } })).toEqual({ kind: "photo", required: true });
    expect(mediaRule({ type: "puzzle", config: { difficulty: "easy", message: null } })).toEqual({ kind: "photo", required: true });
    expect(mediaRule({ type: "media", config: { kind: "video", description: null, peaks: [] } })).toEqual({ kind: "video", required: true });
    expect(mediaRule({ type: "media", config: { kind: "audio", description: null, peaks: [] } })).toEqual({ kind: "audio", required: true });
    expect(mediaRule({ type: "scratch", config: { content: "photo", message: null, caption: null } })).toEqual({ kind: "photo", required: true });
    expect(mediaRule({ type: "scratch", config: { content: "message", message: "x", caption: null } })).toBeNull();
    expect(mediaRule({ type: "mystery", config: { intro: null, clues: [], prompt: null } })).toEqual({ kind: "photo", required: false });
    expect(mediaRule({ type: "letter", config: { date: null, body: "x" } })).toBeNull();
  });

  test("the editor's working copy turns back into exactly what was saved", () => {
    for (const type of PRESENT_TYPES) {
      const saved = contentSchema.parse(SAMPLES[type]);
      const again = validateDraft(draftFromContent(saved));
      expect(again.ok, type).toBe(true);
      if (again.ok) expect(again.content).toEqual(saved);
    }
  });

  test("an unfinished draft says which fields are missing", () => {
    const draft = emptyDraft();
    expect(validateDraft(draft)).toEqual({ ok: false, issues: { type: "typeRequired" } });
    const quiz = validateDraft({ ...draft, type: "quiz" });
    expect(quiz.ok).toBe(false);
    if (!quiz.ok) {
      expect(quiz.issues["config.questions.0.prompt"]).toBe("textRequired");
      expect(quiz.issues["config.questions.0.options.0"]).toBe("textRequired");
    }
    const mystery = validateDraft({ ...draft, type: "mystery" });
    if (!mystery.ok) expect(mystery.issues["secret.answers"]).toBe("answerRequired");
  });

  test("answers match like the database matches them", () => {
    expect(normalizeAnswer("  Amster   dam ", false)).toBe("amster dam");
    expect(normalizeAnswer("  Amster   dam ", true)).toBe("Amster dam");
  });

  test("the preview checks guesses the same way, and hides the reveal until it's right", async () => {
    const checker = localChecker({ answers: ["Amsterdam"], caseSensitive: false, reveal: "April" }, null);
    expect(await checker.mystery(" amsterdam ")).toEqual({ correct: true, reveal: "April", media: null });
    expect(await checker.mystery("Paris")).toEqual({ correct: false, reveal: null, media: null });
    const strict = localChecker({ answers: ["Amsterdam"], caseSensitive: true, reveal: "April" }, null);
    expect((await strict.mystery("amsterdam"))?.correct).toBe(false);
    const quiz = localChecker({ answers: [{ correct: 1, explanation: "Because" }] }, null);
    expect(await quiz.quiz(0, 0)).toEqual({ correct: false, answer: 1, expected: null, explanation: "Because" });
    expect(await quiz.quiz(5, 0)).toBeNull();
    // A typed answer: any accepted answer, capitals and extra spaces aside; never an option index.
    const typed = localChecker({ answers: [{ correct: 0, accepted: ["Le Mans", "Lemans"], explanation: null }] }, null);
    expect(await typed.quiz(0, "  le   MANS ")).toEqual({ correct: true, answer: -1, expected: "Le Mans", explanation: null });
    expect(await typed.quiz(0, "lemans")).toMatchObject({ correct: true });
    expect(await typed.quiz(0, "Paris")).toEqual({ correct: false, answer: -1, expected: "Le Mans", explanation: null });
    expect(await typed.quiz(0, 0)).toBeNull();
    expect(await quiz.quiz(0, "1")).toBeNull();
  });
});

test.describe("games", () => {
  test("chance is fair and in range", () => {
    const counts = [0, 0, 0];
    for (let i = 0; i < 3000; i++) counts[randomIndex(3)]++;
    for (const count of counts) expect(count).toBeGreaterThan(800);
    expect(randomIndex(1)).toBe(0);
  });

  test("a shuffle keeps every piece, and moves at least one", () => {
    const pieces = Array.from({ length: 9 }, (_, i) => i);
    for (let i = 0; i < 50; i++) {
      const mixed = shuffled(pieces);
      expect([...mixed].sort((a, b) => a - b)).toEqual(pieces);
      expect(mixed).not.toEqual(pieces);
    }
  });

  test("the puzzle has fewer pieces on a phone only when hard", () => {
    expect([puzzleGrid("easy", false), puzzleGrid("medium", false), puzzleGrid("hard", false)]).toEqual([3, 4, 5]);
    expect(puzzleGrid("hard", true)).toBe(6);
    expect(slotAt(10, 10, 300, 300, 3)).toBe(0);
    expect(slotAt(299, 299, 300, 300, 3)).toBe(8);
    expect(slotAt(150, 10, 300, 300, 3)).toBe(1);
    expect(slotAt(-1, 10, 300, 300, 3)).toBeNull();
  });

  test("the wheel always turns forward and stops on the drawn segment", () => {
    for (const count of [2, 3, 6, 12]) {
      let rotation = 0;
      for (let index = 0; index < count; index++) {
        for (const jitter of [-0.5, 0, 0.5]) {
          const target = wheelTarget(rotation, index, count, 5, jitter);
          expect(target).toBeGreaterThanOrEqual(rotation + 5 * 360);
          expect(segmentAt(target, count)).toBe(index);
          rotation = target;
        }
      }
    }
  });

  test("the scratch card knows how much foil is gone", () => {
    const pixels = new Uint8ClampedArray(4 * 100).fill(255);
    expect(clearedFraction(pixels, 1)).toBe(0);
    for (let i = 0; i < 60; i++) pixels[i * 4 + 3] = 0;
    expect(clearedFraction(pixels, 1)).toBeCloseTo(0.6);
  });

  test("times read like a player's", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(65.4)).toBe("1:05");
    expect(clock(3723)).toBe("1:02:03");
    expect(clock(Number.NaN)).toBe("0:00");
  });
});

test.describe("recordings", () => {
  const bytes = (...parts: (string | number[])[]) =>
    new Uint8Array(parts.flatMap((part) => (typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : part)));

  test("audio files are recognised by their bytes, whatever they claim to be", () => {
    expect(sniffMime(bytes("RIFF", [0, 0, 0, 0], "WAVE", "fmt "))).toBe("audio/wav");
    expect(sniffMime(bytes("OggS", [0, 2, 0, 0, 0, 0, 0, 0]))).toBe("audio/ogg");
    expect(sniffMime(bytes("ID3", [4, 0, 0, 0, 0, 0, 0, 0]))).toBe("audio/mpeg");
    expect(sniffMime(bytes([0, 0, 0, 0x20], "ftypM4A ", [0, 0, 0, 0]))).toBe("audio/mp4");
    expect(sniffMime(bytes([0, 0, 0, 0x20], "ftypisom", [0, 0, 0, 0]))).toBe("video/mp4");
  });

  test("a waveform is the loudest sample in each slice, scaled to the loudest", () => {
    const samples = new Float32Array(64 * 16);
    for (let i = 0; i < samples.length; i++) samples[i] = i < 512 ? 0.25 : -0.5;
    const peaks = waveformPeaks(samples, 4);
    expect(peaks).toEqual([0.5, 0.5, 1, 1]);
    expect(waveformPeaks(new Float32Array(0), 8)).toEqual([]);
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

test.describe("on the design page", () => {
  // Development only: every kind, played from memory. Nothing is saved.
  test.use({ storageState: signedOut });

  const open = async (page: import("@playwright/test").Page, kind: string, motion: "reduce" | "no-preference" = "reduce") => {
    await page.emulateMedia({ reducedMotion: motion });
    const response = await page.goto(`/en/design/christmas?count=1&kind=${kind}`);
    test.skip(response?.status() === 404, "the design page only exists in development");
    await page.getByRole("button", { name: `${en.surprises.labels.openMe}. Open it` }).click();
    return page.getByRole("dialog");
  };
  const s = en.design.presents;
  const tp = en.surprises.play;

  test("a letter opens from its envelope", async ({ page }) => {
    const dialog = await open(page, "letter");
    await dialog.getByRole("button", { name: tp.letter.open }).click();
    await expect(dialog.getByText(en.design.specimenLetter.slice(0, 30))).toBeVisible();
  });

  test("a photo develops and opens full size", async ({ page }) => {
    const dialog = await open(page, "photo");
    await expect(dialog.getByRole("article").getByRole("heading", { name: s.photo })).toBeVisible();
    await dialog.getByRole("button", { name: tp.photo.enlarge }).click();
    await expect(page.getByRole("dialog").last().getByRole("img")).toBeVisible();
  });

  test("a recording has its own player", async ({ page }) => {
    const dialog = await open(page, "media");
    await expect(dialog.getByRole("button", { name: tp.media.play })).toBeVisible();
    await expect(dialog.getByRole("slider", { name: tp.media.progress })).toBeVisible();
    await expect(dialog.getByText("0:04")).toBeVisible();
  });

  test("a quiz goes one question at a time and keeps the score", async ({ page }) => {
    const dialog = await open(page, "quiz");
    await dialog.getByRole("button", { name: tp.quiz.start }).click();
    await expect(dialog.getByText("Question 1 of 3")).toBeVisible();
    await dialog.getByRole("button", { name: s.quizQ1b }).click();
    await expect(dialog.getByText(tp.quiz.yes)).toBeVisible();
    await expect(dialog.getByText(s.quizQ1why)).toBeVisible();
    await dialog.getByRole("button", { name: tp.quiz.next }).click();
    await dialog.getByRole("button", { name: tp.quiz.false }).click();
    await expect(dialog.getByText(tp.quiz.notQuite)).toBeVisible();
    await dialog.getByRole("button", { name: tp.quiz.next }).click();
    // A typed answer: a wrong one shows the answer.
    const box = dialog.getByRole("textbox", { name: s.quizQ3 });
    await expect(dialog.getByRole("button", { name: tp.quiz.submit, exact: true })).toBeDisabled();
    await box.fill("Paris");
    await box.press("Enter");
    await expect(dialog.getByText(tp.quiz.notQuite)).toBeVisible();
    await expect(dialog.getByText(`The answer: ${s.quizQ3answers[0]}`)).toBeVisible();
    await dialog.getByRole("button", { name: tp.quiz.finish }).click();
    await expect(dialog.getByText("1 / 3")).toBeVisible();
    await expect(dialog.getByText(s.quizEnding)).toBeVisible();
  });

  test("a puzzle is solved piece by piece, and a wrong place says so", async ({ page }) => {
    const dialog = await open(page, "puzzle");
    await dialog.getByRole("button", { name: "Piece 1", exact: true }).click();
    await dialog.getByRole("button", { name: "Place in row 3, column 3" }).click();
    await expect(page.getByText(tp.puzzle.notThere)).toBeAttached();
    // The piece stays in hand after a wrong place: put it where it belongs.
    await dialog.getByRole("button", { name: "Place in row 1, column 1" }).click();
    await expect(dialog.getByRole("button", { name: "Piece 1", exact: true })).toHaveCount(0);
    for (let id = 1; id < 9; id++) {
      await dialog.getByRole("button", { name: `Piece ${id + 1}`, exact: true }).click();
      await dialog.getByRole("button", { name: `Place in row ${Math.floor(id / 3) + 1}, column ${(id % 3) + 1}` }).click();
    }
    await expect(dialog.getByText(s.puzzleMessage)).toBeVisible();
  });

  test("a puzzle piece can be dragged into place", async ({ page, isMobile }) => {
    test.skip(isMobile, "mouse drag; touch uses the same pointer events");
    const dialog = await open(page, "puzzle");
    const piece = dialog.getByRole("button", { name: "Piece 1", exact: true });
    const slot = dialog.getByRole("button", { name: "Place in row 1, column 1" });
    const from = (await piece.boundingBox())!;
    const to = (await slot.boundingBox())!;
    await page.mouse.move(from.x + 4, from.y + 4);
    await page.mouse.down();
    await page.mouse.move(to.x + 10, to.y + 10, { steps: 12 });
    await page.mouse.move(to.x + 4, to.y + 4, { steps: 2 });
    await page.mouse.up();
    await expect(piece).toHaveCount(0);
  });

  test("a scratch card gives way to scratching, or all at once", async ({ page }) => {
    const dialog = await open(page, "scratch");
    await expect(dialog.getByText(tp.scratch.instructions)).toBeVisible();
    const card = dialog.locator("canvas");
    const box = (await card.boundingBox())!;
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 10, box.y + box.height - 10, { steps: 10 });
    await page.mouse.up();
    await expect(dialog.getByText(tp.scratch.keepGoing)).toBeVisible();
    await dialog.getByRole("button", { name: tp.scratch.revealAll }).click();
    await expect(dialog.getByRole("button", { name: tp.scratch.revealAll })).toHaveCount(0);
    await expect(dialog.getByText(s.scratchMessage).first()).toBeVisible();
  });

  /**
   * Once the wheel stops, its result opens in a card of its own (a dialog
   * named after the segment): checks the card shows that segment's meaning,
   * and returns the segment.
   */
  const wheelCard = async (page: import("@playwright/test").Page, timeout: number) => {
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const card = page.getByRole("dialog", { name: new RegExp(`^(${s.wheelSegments.map((segment) => escape(segment.label)).join("|")})$`) });
    await expect(card).toBeVisible({ timeout });
    const name = (await card.getByRole("heading").textContent()) ?? "";
    const segment = s.wheelSegments.find((candidate) => candidate.label === name);
    expect(segment, name).toBeDefined();
    await expect(card.getByText(segment!.result)).toBeVisible();
    return { card, segment: segment! };
  };

  test("the wheel spins once at a time and lands on a result", async ({ page }) => {
    const dialog = await open(page, "wheel");
    await dialog.getByRole("button", { name: tp.wheel.spin }).click();
    await expect(dialog.getByRole("button", { name: tp.wheel.spinning })).toBeDisabled();
    const { card, segment } = await wheelCard(page, 8000);
    // Closing the card leaves the segment and the owner's closing words under the wheel.
    await card.getByRole("button", { name: en.surprises.reveal.close, exact: true }).first().click();
    await expect(card).toBeHidden();
    await expect(dialog.getByRole("button", { name: tp.wheel.again })).toBeEnabled();
    const below = dialog.locator("[aria-live=polite]");
    await expect(below.getByText(segment.label, { exact: true })).toBeVisible();
    await expect(below.getByText(s.wheelEnding)).toBeVisible();
  });

  test("a mystery takes clues, hints and guesses before its reveal", async ({ page }) => {
    const dialog = await open(page, "mystery");
    await dialog.getByRole("button", { name: tp.mystery.begin }).click();
    await dialog.getByRole("button", { name: tp.mystery.showHint }).first().click();
    await expect(dialog.getByText(s.mysteryClues[0].hint)).toBeVisible();
    await dialog.getByRole("button", { name: /Next clue/ }).click();
    await expect(dialog.getByText(s.mysteryClues[1].text)).toBeVisible();
    const box = dialog.getByRole("textbox", { name: s.mysteryPrompt });
    await box.fill("Venice");
    await dialog.getByRole("button", { name: tp.mystery.submit }).click();
    await expect(dialog.getByText(tp.mystery.wrong)).toBeVisible();
    await expect(dialog.getByText(s.mysteryReveal)).toHaveCount(0);
    await box.fill("  amsterdam ");
    await dialog.getByRole("button", { name: tp.mystery.submit }).click();
    await expect(dialog.getByText(s.mysteryReveal)).toBeVisible();
  });

  test("with full motion, the opening plays before the contents, and the wheel still settles", async ({ page }) => {
    const dialog = await open(page, "wheel", "no-preference");
    await expect(dialog.getByRole("button", { name: tp.wheel.spin })).toBeVisible({ timeout: 10_000 });
    await dialog.getByRole("button", { name: tp.wheel.spin }).click();
    await expect(dialog.getByRole("button", { name: tp.wheel.spinning })).toBeDisabled();
    const { card } = await wheelCard(page, 10_000);
    // Escape closes the card too.
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    await expect(dialog.getByRole("button", { name: tp.wheel.again })).toBeEnabled();
  });

  test("a typed answer counts whatever its capitals and spaces", async ({ page }) => {
    const dialog = await open(page, "quiz");
    await dialog.getByRole("button", { name: tp.quiz.start }).click();
    await dialog.getByRole("button", { name: s.quizQ1a }).click();
    await dialog.getByRole("button", { name: tp.quiz.next }).click();
    await dialog.getByRole("button", { name: tp.quiz.true }).click();
    await dialog.getByRole("button", { name: tp.quiz.next }).click();
    await dialog.getByRole("textbox", { name: s.quizQ3 }).fill(`  ${s.quizQ3answers[1].toUpperCase()} `);
    await dialog.getByRole("button", { name: tp.quiz.submit, exact: true }).click();
    await expect(dialog.getByText(tp.quiz.yes)).toBeVisible();
    await expect(dialog.getByText(/^The answer:/)).toHaveCount(0);
  });

  test("a lesson is read, then questioned, then closed", async ({ page }) => {
    const dialog = await open(page, "lesson");
    await expect(dialog.getByText(s.lessonBody.split("\n")[0])).toBeVisible();
    await expect(dialog.getByText("Then 2 questions")).toBeVisible();
    await dialog.getByRole("button", { name: tp.lesson.continue }).click();
    await expect(dialog.getByText("Question 1 of 2")).toBeVisible();
    await dialog.getByRole("button", { name: s.lessonQ1a }).click();
    await expect(dialog.getByText(tp.quiz.yes)).toBeVisible();
    await expect(dialog.getByText(s.lessonQ1why)).toBeVisible();
    await dialog.getByRole("button", { name: tp.quiz.next }).click();
    await dialog.getByRole("button", { name: tp.quiz.true }).click();
    await expect(dialog.getByText(tp.quiz.notQuite)).toBeVisible();
    await dialog.getByRole("button", { name: tp.quiz.finish }).click();
    await expect(dialog.getByText("1 / 2")).toBeVisible();
    await expect(dialog.getByText(s.lessonClosing)).toBeVisible();
    await dialog.getByRole("button", { name: tp.lesson.again }).click();
    await expect(dialog.getByRole("button", { name: tp.lesson.continue })).toBeVisible();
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

  test("the owner wraps a present, fills it, previews it and deletes it", async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/en/surprises/manage");
    const tw = en.surprises.workshop;
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const add = page.getByRole("button", { name: tw.add });
    test.skip(!(await add.isEnabled().catch(() => false)), "the test account doesn't prepare the surprises, or the tree is full");
    const te = en.surprises.editor;
    const tf = te.forms;
    await add.click();
    await expect(page).toHaveURL(/\/surprises\/manage\/[0-9a-f-]{36}$/);
    const editor = page.url();
    try {
      // A draft, so the partner never sees it.
      await expect(page.getByRole("radio", { name: new RegExp(`^${te.draft}`) })).toBeChecked();

      // A letter, saved and read back.
      await page.getByRole("button", { name: new RegExp(`^${en.surprises.types.letter.name}`) }).click();
      await page.getByLabel(tf.letterBody).fill("E2E letter: **hello**");
      await page.getByRole("button", { name: te.saveContent }).click();
      await expect(page.getByText(te.contentSaved, { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByLabel(tf.letterBody)).toHaveValue("E2E letter: **hello**");

      // Changed into a mystery: its answers are kept apart, and come back for the owner.
      await page.getByRole("button", { name: te.changeType }).click();
      await page.getByRole("button", { name: new RegExp(`^${en.surprises.types.mystery.name}`) }).click();
      await page.getByRole("button", { name: te.saveContent }).click();
      await expect(page.getByText(en.surprises.errors.answerRequired)).toBeVisible();
      await page.getByLabel(tf.clueText).fill("Canals, but not Venice");
      await page.getByRole("textbox", { name: "Accepted answer 1" }).fill("Amsterdam");
      await page.getByLabel(tf.reveal).fill("E2E reveal");
      await page.getByRole("button", { name: te.saveContent }).click();
      await expect(page.getByText(te.contentSaved, { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByRole("textbox", { name: "Accepted answer 1" })).toHaveValue("Amsterdam");
      await expect(page.getByLabel(tf.reveal)).toHaveValue("E2E reveal");

      // Previewed as the partner will play it.
      await page.getByRole("button", { name: /^Open it as / }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox", { name: en.surprises.play.mystery.prompt }).fill("venice");
      await dialog.getByRole("button", { name: en.surprises.play.mystery.submit }).click();
      await expect(dialog.getByText(en.surprises.play.mystery.wrong)).toBeVisible();
      await dialog.getByRole("textbox", { name: en.surprises.play.mystery.prompt }).fill(" AMSTERDAM ");
      await dialog.getByRole("button", { name: en.surprises.play.mystery.submit }).click();
      await expect(dialog.getByText("E2E reveal")).toBeVisible();
      await dialog.getByRole("button", { name: en.surprises.reveal.close }).click();

      // The workshop names what it holds.
      await page.goto("/en/surprises/manage");
      await expect(page.getByText(en.surprises.types.mystery.name, { exact: true }).first()).toBeVisible();
    } finally {
      await page.goto(editor);
      await page.getByRole("button", { name: te.removePresent }).click();
      await page.getByRole("button", { name: te.removeConfirm }).click();
      await expect(page).toHaveURL(/\/surprises\/manage$/);
    }
  });

  test("the workshop is the owner's, and anyone else finds nothing there", async ({ page }) => {
    await page.goto("/en/surprises/manage");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      new RegExp(`^(${en.surprises.workshop.title}|${en.errors.notFoundTitle})$`),
    );
  });
});
