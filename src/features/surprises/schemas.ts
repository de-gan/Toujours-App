import { z } from "zod";
import { locales } from "@/i18n/config";
import { INTRO_MAX, LABEL_MAX, TITLE_MAX } from "./constants";

/** Error codes are translated by the UI (t.surprises.errors). */

export const idSchema = z.uuid();
export const localeSchema = z.enum(locales);

const instant = z.iso.datetime({ offset: true });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value));

export const experienceSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, "titleRequired").max(TITLE_MAX),
  description: optionalText(INTRO_MAX),
  ready: z.boolean(),
  /** When the partner can step in. */
  publishAt: instant,
});
export type ExperienceInput = z.input<typeof experienceSchema>;

export const presentSchema = z
  .object({
    id: idSchema,
    title: z.string().trim().min(1, "titleRequired").max(TITLE_MAX),
    label: optionalText(LABEL_MAX),
    wrapping: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
    ready: z.boolean(),
    /** When it appears under the tree; null = as soon as it is ready. */
    appearAt: instant.nullable(),
    /** When it can be opened; null = as soon as it appears. */
    unlockAt: instant.nullable(),
  })
  .refine((value) => !value.appearAt || !value.unlockAt || Date.parse(value.unlockAt) >= Date.parse(value.appearAt), {
    message: "unlockBeforeAppear",
    path: ["unlockAt"],
  });
export type PresentInput = z.input<typeof presentSchema>;

export const moveSchema = z.object({ id: idSchema, direction: z.enum(["up", "down"]) });

/** What happens to a present's photo, film or recording when its content is saved. */
export const mediaChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("keep") }),
  z.object({ action: z.literal("remove") }),
  z.object({
    action: z.literal("upload"),
    path: z.string().max(200),
    kind: z.enum(["photo", "video", "audio"]),
    derivatives: z
      .object({
        thumb: z.enum(["webp", "jpg"]).nullable(),
        display: z.enum(["webp", "jpg"]).nullable(),
        poster: z.enum(["webp", "jpg"]).nullable(),
      })
      .partial(),
    metadata: z
      .object({
        width: z.number().int().positive().max(40000),
        height: z.number().int().positive().max(40000),
        duration: z
          .number()
          .nonnegative()
          .max(60 * 60 * 6),
      })
      .partial(),
  }),
]);
export type MediaChange = z.input<typeof mediaChangeSchema>;

export const answerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("quiz"), itemId: idSchema, question: z.number().int().min(0).max(99), option: z.number().int().min(0).max(9) }),
  z.object({ type: z.literal("mystery"), itemId: idSchema, answer: z.string().trim().min(1).max(200) }),
  /** A typed answer to a quiz or lesson question. */
  z.object({ type: z.literal("typed"), itemId: idSchema, question: z.number().int().min(0).max(99), answer: z.string().trim().min(1).max(200) }),
]);
export type AnswerInput = z.input<typeof answerSchema>;
