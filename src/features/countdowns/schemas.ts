import { z } from "zod";
import { isTimeZone } from "@/features/home/time";
import {
  ACCENT_PATTERN,
  COUNTDOWN_CATEGORIES,
  COUNTDOWN_DESCRIPTION_MAX,
  COUNTDOWN_ICONS,
  COUNTDOWN_TITLE_MAX,
} from "./constants";

/** Error codes are translated by the UI (t.countdowns.errors). */

export const countdownIdSchema = z.uuid();

/** A real calendar day, YYYY-MM-DD. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  });

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value));

/**
 * A countdown as people set it: a title, the day (and optional time) where
 * it happens, its zone, and how it looks. A last day is optional, for
 * occasions that last.
 */
export const countdownSchema = z
  .object({
    id: countdownIdSchema.nullable(),
    title: z.string().trim().max(COUNTDOWN_TITLE_MAX),
    description: optionalText(COUNTDOWN_DESCRIPTION_MAX),
    category: z.enum(COUNTDOWN_CATEGORIES),
    date: day,
    /** Null: the whole day. */
    time: clock.nullable(),
    timeZone: z.string().refine(isTimeZone, "badTimeZone"),
    endDate: day.nullable(),
    icon: z.enum(COUNTDOWN_ICONS).nullable(),
    accent: z
      .string()
      .transform((value) => value.toLowerCase())
      .pipe(z.string().regex(ACCENT_PATTERN))
      .nullable(),
    repeatsYearly: z.boolean(),
    main: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (!value.title) ctx.addIssue({ code: "custom", message: "titleRequired", path: ["title"] });
    if (value.endDate && value.endDate < value.date) {
      ctx.addIssue({ code: "custom", message: "endBeforeStart", path: ["endDate"] });
    }
  });
export type CountdownInput = z.input<typeof countdownSchema>;
