import { z } from "zod";
import { EVENT_TITLE_MAX, EVENT_TYPES, PLACE_MAX } from "./constants";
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
 * A date as people set it: a day, an optional time and the time zone where
 * it happens. The reunion has an optional place and last day instead of a
 * title; every other date needs a title.
 */
export const eventSchema = z
  .object({
    id: idSchema.nullable(),
    type: z.enum(EVENT_TYPES),
    title: blankToNull(EVENT_TITLE_MAX),
    place: blankToNull(PLACE_MAX),
    date: day,
    /** Null: the whole day. */
    time: clock.nullable(),
    timeZone: z.string().refine(isTimeZone, "badTimeZone"),
    /** The reunion's last day together, if known. */
    endDate: day.nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.type !== "reunion" && !value.title) {
      ctx.addIssue({ code: "custom", message: "titleRequired", path: ["title"] });
    }
    if (value.endDate && value.endDate < value.date) {
      ctx.addIssue({ code: "custom", message: "endBeforeStart", path: ["endDate"] });
    }
  });
export type EventInput = z.input<typeof eventSchema>;
