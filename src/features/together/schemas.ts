import { z } from "zod";
import {
  BUCKET_DESCRIPTION_MAX,
  BUCKET_TITLE_MAX,
  LOCATION_LABEL_MAX,
  MOODS,
  MOOD_NOTE_MAX,
  VISIBILITIES,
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

/** A calendar day, not before 1900 and not more than two days ahead (time zones). */
const pastDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value &&
      date.getUTCFullYear() >= 1900 &&
      date.getTime() <= Date.now() + 2 * 86_400_000
    );
  });

const anyDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  });

export const moodSchema = z.object({
  mood: z.enum(MOODS),
  note: optionalText(MOOD_NOTE_MAX),
  visibility: z.enum(VISIBILITIES),
});
export type MoodInput = z.input<typeof moodSchema>;

export const bucketItemSchema = z.object({
  title: z.string().trim().min(1, "titleRequired").max(BUCKET_TITLE_MAX),
  description: optionalText(BUCKET_DESCRIPTION_MAX),
  targetDate: anyDay.nullable(),
});
export type BucketItemInput = z.input<typeof bucketItemSchema>;

export const completionSchema = z.object({
  id: idSchema,
  /** The day it happened, or null to mark it not done. */
  completedOn: pastDay.nullable(),
  /** "We've started" (in_progress) vs not yet (planned), when not completed. */
  started: z.boolean(),
});
export type CompletionInput = z.input<typeof completionSchema>;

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
export type LocationInput = z.input<typeof locationSchema>;

/** A completion day is stored as midday UTC, so it reads as the same day everywhere. */
export const dayToTimestamp = (day: string) => `${day}T12:00:00.000Z`;
