/**
 * What each kind of present holds, validated the same way in the editor
 * (early feedback) and in the server action (the check that counts).
 *
 * Every type has a public `config` (stored in surprise_items.config and
 * sent to the recipient when they open it) and, for the quiz and the
 * mystery, a `secret` (surprise_item_secrets: the answers, never sent;
 * guesses are checked by check_present_answer()). Error messages are codes
 * translated by the UI (t.surprises.errors).
 */
import { z } from "zod";
import { LETTER_MAX } from "../constants";

export const PRESENT_TYPES = ["letter", "photo", "media", "quiz", "puzzle", "scratch", "wheel", "mystery", "fortune"] as const;
export type PresentType = (typeof PRESENT_TYPES)[number];
export const isPresentType = (value: unknown): value is PresentType =>
  typeof value === "string" && (PRESENT_TYPES as readonly string[]).includes(value);

/** Limits, shared by the forms (maxLength) and the checks. */
export const LIMITS = {
  caption: 500,
  description: 1000,
  intro: 1000,
  ending: 1000,
  questions: 20,
  prompt: 300,
  option: 120,
  options: 6,
  explanation: 500,
  segments: 12,
  segmentLabel: 40,
  segmentResult: 300,
  clues: 10,
  clue: 500,
  hint: 300,
  answers: 5,
  answer: 100,
  reveal: 2000,
  fortunes: 12,
  fortune: 200,
  peaks: 128,
} as const;

/** Optional text: trimmed, blank becomes null. */
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const required = (max: number) => z.string().trim().min(1, "textRequired").max(max);

/** A real calendar day, YYYY-MM-DD, or nothing. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => new Date(`${value}T00:00:00Z`).toISOString().startsWith(value))
  .nullish()
  .transform((value) => value ?? null);

/* --------------------------------------------------------------- configs */

export const letterConfig = z.object({
  date: day,
  /** The letters' own marks: paragraphs, **bold**, *italic*, line breaks. */
  body: required(LETTER_MAX),
});

export const PHOTO_STYLES = ["polaroid", "frame", "postcard"] as const;
export const photoConfig = z.object({
  caption: optional(LIMITS.caption),
  date: day,
  style: z.enum(PHOTO_STYLES),
});

export const mediaConfig = z.object({
  kind: z.enum(["video", "audio"]),
  description: optional(LIMITS.description),
  /** Audio waveform drawn by the player, measured in the owner's browser. */
  peaks: z.array(z.number().min(0).max(1)).max(LIMITS.peaks).default([]),
});

const question = z.object({
  prompt: required(LIMITS.prompt),
  format: z.enum(["choice", "truefalse"]),
  /** Choice: 2–6 options. True/false: none (the labels are the interface's). */
  options: z.array(required(LIMITS.option)).max(LIMITS.options),
});

export const quizConfig = z
  .object({
    intro: optional(LIMITS.intro),
    questions: z.array(question).min(1, "questionsRequired").max(LIMITS.questions),
    ending: optional(LIMITS.ending),
  })
  .superRefine((value, ctx) => {
    value.questions.forEach((q, index) => {
      if (q.format === "choice" && q.options.length < 2) {
        ctx.addIssue({ code: "custom", message: "optionsRequired", path: ["questions", index, "options"] });
      }
      if (q.format === "truefalse" && q.options.length > 0) {
        ctx.addIssue({ code: "custom", message: "invalidInput", path: ["questions", index, "options"] });
      }
    });
  });

export const PUZZLE_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const puzzleConfig = z.object({
  difficulty: z.enum(PUZZLE_DIFFICULTIES),
  message: optional(LIMITS.ending),
});

export const scratchConfig = z
  .object({
    content: z.enum(["message", "photo"]),
    message: optional(LIMITS.ending),
    caption: optional(LIMITS.caption),
  })
  .superRefine((value, ctx) => {
    if (value.content === "message" && !value.message) {
      ctx.addIssue({ code: "custom", message: "textRequired", path: ["message"] });
    }
  });

export const wheelConfig = z.object({
  segments: z
    .array(z.object({ label: required(LIMITS.segmentLabel), result: required(LIMITS.segmentResult) }))
    .min(2, "segmentsRequired")
    .max(LIMITS.segments),
  ending: optional(LIMITS.ending),
});

export const mysteryConfig = z.object({
  intro: optional(LIMITS.intro),
  clues: z
    .array(z.object({ text: required(LIMITS.clue), hint: optional(LIMITS.hint) }))
    .min(1, "cluesRequired")
    .max(LIMITS.clues),
  /** The question the answer box asks, e.g. "Where are we going?". */
  prompt: optional(LIMITS.prompt),
});

export const fortuneConfig = z.object({
  fortunes: z.array(required(LIMITS.fortune)).min(1, "fortunesRequired").max(LIMITS.fortunes),
  ending: optional(LIMITS.ending),
});

/* --------------------------------------------------------------- secrets */

export const quizSecret = z.object({
  answers: z.array(
    z.object({
      /** Index of the right option; for true/false, 0 is true and 1 false. */
      correct: z.number().int().min(0).max(LIMITS.options - 1),
      explanation: optional(LIMITS.explanation),
    }),
  ),
});

export const mysterySecret = z.object({
  answers: z.array(required(LIMITS.answer)).min(1, "answerRequired").max(LIMITS.answers),
  caseSensitive: z.boolean(),
  reveal: required(LIMITS.reveal),
});

/* ---------------------------------------------------------------- whole */

/**
 * A present's content as the editor sends it. Media travels separately
 * (uploaded first, then named in the action) and is checked against
 * `mediaRule`.
 */
export const contentSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("letter"), config: letterConfig }),
    z.object({ type: z.literal("photo"), config: photoConfig }),
    z.object({ type: z.literal("media"), config: mediaConfig }),
    z.object({ type: z.literal("quiz"), config: quizConfig, secret: quizSecret }),
    z.object({ type: z.literal("puzzle"), config: puzzleConfig }),
    z.object({ type: z.literal("scratch"), config: scratchConfig }),
    z.object({ type: z.literal("wheel"), config: wheelConfig }),
    z.object({ type: z.literal("mystery"), config: mysteryConfig, secret: mysterySecret }),
    z.object({ type: z.literal("fortune"), config: fortuneConfig }),
  ])
  .superRefine((value, ctx) => {
    if (value.type !== "quiz") return;
    const { questions } = value.config;
    const { answers } = value.secret;
    if (answers.length !== questions.length) {
      ctx.addIssue({ code: "custom", message: "invalidInput", path: ["secret", "answers"] });
      return;
    }
    answers.forEach((answer, index) => {
      const count = questions[index].format === "truefalse" ? 2 : questions[index].options.length;
      if (answer.correct >= count) {
        ctx.addIssue({ code: "custom", message: "invalidInput", path: ["secret", "answers", index, "correct"] });
      }
    });
  });
export type ContentInput = z.input<typeof contentSchema>;
export type Content = z.output<typeof contentSchema>;

export type LetterConfig = z.output<typeof letterConfig>;
export type PhotoConfig = z.output<typeof photoConfig>;
export type MediaConfig = z.output<typeof mediaConfig>;
export type QuizConfig = z.output<typeof quizConfig>;
export type PuzzleConfig = z.output<typeof puzzleConfig>;
export type ScratchConfig = z.output<typeof scratchConfig>;
export type WheelConfig = z.output<typeof wheelConfig>;
export type MysteryConfig = z.output<typeof mysteryConfig>;
export type FortuneConfig = z.output<typeof fortuneConfig>;
export type QuizSecret = z.output<typeof quizSecret>;
export type MysterySecret = z.output<typeof mysterySecret>;

/** The public config of each type, for reading a stored row back. */
export const CONFIG_SCHEMA = {
  letter: letterConfig,
  photo: photoConfig,
  media: mediaConfig,
  quiz: quizConfig,
  puzzle: puzzleConfig,
  scratch: scratchConfig,
  wheel: wheelConfig,
  mystery: mysteryConfig,
  fortune: fortuneConfig,
} as const;

/** Just the type and its public config, narrowable by type. */
export type TypedConfig = { [K in Content["type"]]: Pick<Extract<Content, { type: K }>, "type" | "config"> }[Content["type"]];

/** What media a type needs, given its config. */
export type MediaRule = { kind: "photo" | "video" | "audio"; required: boolean } | null;

export function mediaRule(content: TypedConfig): MediaRule {
  switch (content.type) {
    case "photo":
    case "puzzle":
      return { kind: "photo", required: true };
    case "media":
      return { kind: content.config.kind, required: true };
    case "scratch":
      return content.config.content === "photo" ? { kind: "photo", required: true } : null;
    case "mystery":
      return { kind: "photo", required: false };
    default:
      return null;
  }
}

/** surprise_items.item_type for a present's one item. */
export function itemTypeFor(content: TypedConfig): string {
  if (content.type === "media") return content.config.kind;
  return content.type;
}

/** Answers are compared like the database does: trimmed, inner spaces collapsed, case per setting. */
export function normalizeAnswer(value: string, caseSensitive: boolean): string {
  const collapsed = value.trim().replace(/\s+/g, " ");
  return caseSensitive ? collapsed : collapsed.toLowerCase();
}
