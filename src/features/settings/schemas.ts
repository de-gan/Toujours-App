import { z } from "zod";
import { isTimeZone } from "@/features/home/time";
import {
  DISPLAY_NAME_MAX,
  DISTANCE_UNITS,
  NOTIFICATION_KEYS,
  PASSWORD_MAX,
  PASSWORD_MIN,
  SPACE_NAME_MAX,
  THEMES,
} from "./constants";

/** Error codes are translated by the UI (t.settings.errors). */

export const displayNameSchema = z.string().trim().max(DISPLAY_NAME_MAX, "nameTooLong");

export const themeSchema = z.enum(THEMES);

export const notificationsSchema = z.object(
  Object.fromEntries(NOTIFICATION_KEYS.map((key) => [key, z.boolean()])) as Record<
    (typeof NOTIFICATION_KEYS)[number],
    z.ZodBoolean
  >,
);

/** The daily reminder's time, as a time field gives it. */
export const reminderTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** A real calendar day, YYYY-MM-DD, not in the future (checked against `today`). */
const pastDay = (today: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "badDate")
    .refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
    }, "badDate")
    .refine((value) => value >= "1900-01-01" && value <= today, "badDate");

/**
 * The space's shared settings. `today` is the latest day "together since"
 * may be: the server passes tomorrow in UTC so nobody east of it is refused.
 */
export const spaceSettingsSchema = (today: string) =>
  z.object({
    name: z.string().trim().min(1, "nameRequired").max(SPACE_NAME_MAX, "nameTooLong"),
    togetherSince: pastDay(today).nullable(),
    distanceUnit: z.enum(DISTANCE_UNITS),
    /** Where the space's day starts and ends (daily affirmation). */
    dayTimeZone: z.string().refine(isTimeZone, "badTimeZone"),
  });

/** Passwords are never trimmed: spaces can be part of one. */
export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, "currentRequired").max(1024, "currentRequired"),
    next: z.string().min(PASSWORD_MIN, "passwordTooShort").max(PASSWORD_MAX, "passwordTooLong"),
    confirm: z.string(),
  })
  .refine((value) => value.next === value.confirm, { message: "passwordsDiffer", path: ["confirm"] })
  .refine((value) => value.next !== value.current, { message: "passwordUnchanged", path: ["next"] });

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "currentRequired").max(1024, "currentRequired"),
  deleteContent: z.boolean(),
});

export type SpaceSettingsInput = z.input<ReturnType<typeof spaceSettingsSchema>>;
export type PasswordChangeInput = z.input<typeof passwordChangeSchema>;
export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;
