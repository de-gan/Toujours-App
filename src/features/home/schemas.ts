import { z } from "zod";
import { EVENT_TITLE_MAX, OTHER_EVENT_TYPES } from "./constants";
import { isTimeZone } from "./time";

/** Error codes are translated by the UI (t.home.errors). */

export const idSchema = z.uuid();

/** A real calendar day, YYYY-MM-DD. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  });

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const blankToNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value));

/**
 * A date on the shared calendar ("Coming up"), as people set it: an
 * occasion, a title, a day, an optional time and the time zone where it
 * happens. Countdowns, the reunion among them, are set in features/countdowns.
 */
export const eventSchema = z
  .object({
    id: idSchema.nullable(),
    type: z.enum(OTHER_EVENT_TYPES),
    title: blankToNull(EVENT_TITLE_MAX),
    date: day,
    /** Null: the whole day. */
    time: clock.nullable(),
    timeZone: z.string().refine(isTimeZone, "badTimeZone"),
    repeatsYearly: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (!value.title) ctx.addIssue({ code: "custom", message: "titleRequired", path: ["title"] });
  });
export type EventInput = z.input<typeof eventSchema>;
