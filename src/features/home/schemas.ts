import { z } from "zod";
import { ACCENT_PATTERN } from "@/features/countdowns/constants";
import { EVENT_DESCRIPTION_MAX, EVENT_LOCATION_MAX, EVENT_TITLE_MAX, EVENT_TYPES } from "./constants";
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
 * An event on the shared calendar, as people set it: a category, a title, a
 * day, optional start and end times, the time zone where it happens, an
 * optional description, location and colour, and whether it comes back
 * every year. Countdowns are set in features/countdowns.
 */
export const eventSchema = z
  .object({
    id: idSchema.nullable(),
    type: z.enum(EVENT_TYPES),
    title: blankToNull(EVENT_TITLE_MAX),
    description: blankToNull(EVENT_DESCRIPTION_MAX),
    location: blankToNull(EVENT_LOCATION_MAX),
    date: day,
    /** Null: the whole day. */
    startTime: clock.nullable(),
    /** Null: no set end. Only with a start time, and after it, on the same day. */
    endTime: clock.nullable(),
    timeZone: z.string().refine(isTimeZone, "badTimeZone"),
    /** #rrggbb, or null for the category's colour. */
    accent: z.string().regex(ACCENT_PATTERN).nullable(),
    repeatsYearly: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (!value.title) ctx.addIssue({ code: "custom", message: "titleRequired", path: ["title"] });
    if (value.endTime && !value.startTime) {
      ctx.addIssue({ code: "custom", message: "startTimeRequired", path: ["startTime"] });
    } else if (value.endTime && value.startTime && value.endTime <= value.startTime) {
      ctx.addIssue({ code: "custom", message: "endBeforeStart", path: ["endTime"] });
    }
  });
export type EventInput = z.input<typeof eventSchema>;
