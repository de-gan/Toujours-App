import { z } from "zod";
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, PAPERS } from "./constants";

/** A title is optional: blank means none. */
const title = z
  .string()
  .trim()
  .max(NOTE_TITLE_MAX)
  .transform((value) => (value === "" ? null : value));

/** Leading space and line breaks are the author's; trailing space goes. */
const body = z
  .string()
  .max(NOTE_BODY_MAX)
  .transform((value) => value.replace(/\s+$/, ""))
  .refine((value) => value.trim() !== "");

export const noteIdSchema = z.uuid();

export const writeNoteSchema = z.object({ title, body, paper: z.enum(PAPERS) });
export type WriteNoteInput = z.input<typeof writeNoteSchema>;

export const editNoteSchema = writeNoteSchema.extend({ id: noteIdSchema });
export type EditNoteInput = z.input<typeof editNoteSchema>;
