import { z } from "zod";
import {
  ANSWER_MAX,
  BUCKET_CATEGORIES,
  BUCKET_DESCRIPTION_MAX,
  BUCKET_TITLE_MAX,
  CARD_CATEGORIES,
  LOCATION_LABEL_MAX,
  MOODS,
  MOOD_NOTE_MAX,
  NEED_MAX,
} from "./constants";

/** Error codes are translated by the UI (t.together.errors). */

export const idSchema = z.uuid();

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

const isRealDay = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** A calendar day, not before 1900 and not more than two days ahead (time zones). */
const pastDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) =>
      isRealDay(value) &&
      new Date(`${value}T00:00:00Z`).getUTCFullYear() >= 1900 &&
      Date.parse(`${value}T00:00:00Z`) <= Date.now() + 2 * 86_400_000,
  );

export const anyDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDay);

/* -------------------------------------------------------------- check in */

export const checkInSchema = z.object({
  mood: z.enum(MOODS),
  note: optionalText(MOOD_NOTE_MAX),
  want: optionalText(NEED_MAX),
  need: optionalText(NEED_MAX),
  wouldLike: optionalText(NEED_MAX),
});
export type CheckInInput = z.input<typeof checkInSchema>;

/* ----------------------------------------------------------- bucket list */

/** A photo the browser just uploaded to the member's own folder (checked again on the server). */
const uploadedPhotoSchema = z.object({
  path: z.string().min(1).max(300),
  derivatives: z.object({
    thumb: z.enum(["webp", "jpg"]).optional(),
    display: z.enum(["webp", "jpg"]).optional(),
  }),
  metadata: z.object({
    width: z.number().int().positive().max(20_000).optional(),
    height: z.number().int().positive().max(20_000).optional(),
  }),
});

export const bucketItemSchema = z.object({
  title: z.string().trim().min(1, "titleRequired").max(BUCKET_TITLE_MAX),
  description: optionalText(BUCKET_DESCRIPTION_MAX),
  category: z.enum(BUCKET_CATEGORIES).nullable(),
  targetDate: anyDay.nullable(),
  /** "keep" the current photo, "remove" it, or a new upload to use instead. */
  photo: z.union([z.literal("keep"), z.literal("remove"), uploadedPhotoSchema]),
});
export type BucketItemInput = z.input<typeof bucketItemSchema>;

export const completionSchema = z.object({
  id: idSchema,
  /** The day it happened, or null to mark it not done. */
  completedOn: pastDay.nullable(),
});
export type CompletionInput = z.input<typeof completionSchema>;

/* ------------------------------------------------------ daily connection */

export const answerSchema = z
  .object({
    day: anyDay,
    answer: optionalText(ANSWER_MAX),
    choice: z.union([z.literal(0), z.literal(1)]).nullable(),
    done: z.boolean(),
  })
  .refine((value) => value.answer !== null || value.choice !== null || value.done, { message: "answerRequired" });
export type AnswerInput = z.input<typeof answerSchema>;

/* ---------------------------------------------------- conversation cards */

export const drawSchema = z.object({
  category: z.enum(CARD_CATEGORIES).nullable(),
  /** The card the person was looking at (null if the table was empty). */
  from: idSchema.nullable(),
});
export type DrawInput = z.input<typeof drawSchema>;

/* -------------------------------------------------------------- location */

export const placeQuerySchema = z.string().trim().min(2).max(80);

export const locationSchema = z.object({
  label: z.string().trim().min(1).max(LOCATION_LABEL_MAX),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z
    .string()
    .max(64)
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    })
    .nullable(),
  sharing: z.boolean(),
});
/** The city alone, found by the iPhone: whether it is shared stays as it was. */
export const citySchema = locationSchema.omit({ sharing: true });
export type CityInput = z.input<typeof citySchema>;
export type LocationInput = z.input<typeof locationSchema>;

/** A completion day is stored as midday UTC, so it reads as the same day everywhere. */
export const dayToTimestamp = (day: string) => `${day}T12:00:00.000Z`;
