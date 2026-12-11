import { z } from "zod";
import { locales } from "@/i18n/config";
import { BODY_MAX, LETTER_TYPES, NOTE_BODY_MAX, TITLE_MAX, isCategoryFor } from "./constants";

/** Error codes are translated by the UI (t.letters.errors). */

export const letterIdSchema = z.uuid();

const title = z.string().trim().max(TITLE_MAX, "tooLong");
/** Trailing space goes; leading space and inner line breaks are the author's. */
const body = z
  .string()
  .max(BODY_MAX, "tooLong")
  .transform((value) => value.replace(/\s+$/, ""));
const instant = z.iso.datetime({ offset: true }).nullable();

export const letterTextSchema = z.object({ title, body });

export const saveLetterSchema = z
  .object({
    id: letterIdSchema.nullable(),
    intent: z.enum(["draft", "send"]),
    type: z.enum(LETTER_TYPES),
    category: z.string().nullable(),
    publishAt: instant,
    unlockAt: instant,
    sourceLocale: z.enum(locales),
    title,
    body,
    /** A translation the author has reviewed for the text above, or null for none. */
    translation: z
      .object({
        title,
        body,
        origin: z.enum(["author", "machine"]),
      })
      .nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.category !== null && !isCategoryFor(value.type, value.category)) {
      ctx.addIssue({
        code: "custom",
        path: ["category"],
        message: "invalidInput",
      });
    }
    if (value.type === "note" && value.body.length > NOTE_BODY_MAX) {
      ctx.addIssue({ code: "custom", path: ["body"], message: "tooLong" });
    }
  });

export type SaveLetterInput = z.input<typeof saveLetterSchema>;
export type SaveLetter = z.output<typeof saveLetterSchema>;
