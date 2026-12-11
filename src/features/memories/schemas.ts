import { z } from "zod";

/** Error codes are translated by the UI (t.memories.errors). */

const uuid = z.uuid();

/** A calendar date the memory happened on, not in the far future. */
const eventDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "dateInvalid")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
    const year = date.getUTCFullYear();
    return year >= 1900 && date.getTime() <= Date.now() + 2 * 24 * 60 * 60 * 1000;
  }, "dateInvalid");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .transform((value) => (value === "" ? null : value));

export const memoryDetailsSchema = z.object({
  title: optionalText(120),
  caption: optionalText(2000),
  eventDate,
});

export type MemoryDetailsInput = z.input<typeof memoryDetailsSchema>;
export type MemoryDetails = z.output<typeof memoryDetailsSchema>;

/** Presentation hints measured in the browser. Display-only; never trusted for access. */
export const clientMetadataSchema = z
  .object({
    width: z.number().int().positive().max(40000),
    height: z.number().int().positive().max(40000),
    duration: z.number().nonnegative().max(60 * 60 * 6),
  })
  .partial();

export const finalizeUploadSchema = z.object({
  path: z.string().max(200),
  kind: z.enum(["photo", "video", "drawing"]),
  derivatives: z
    .object({
      thumb: z.enum(["webp", "jpg"]).nullable(),
      display: z.enum(["webp", "jpg"]).nullable(),
      poster: z.enum(["webp", "jpg"]).nullable(),
    })
    .partial(),
  metadata: clientMetadataSchema,
  details: memoryDetailsSchema,
  albumIds: z.array(uuid).max(50),
});

export type FinalizeUploadInput = z.input<typeof finalizeUploadSchema>;

export const updateMemorySchema = z.object({
  id: uuid,
  details: memoryDetailsSchema,
  albumIds: z.array(uuid).max(50),
});

export const albumDetailsSchema = z.object({
  title: z.string().trim().min(1, "titleRequired").max(80, "tooLong"),
  description: optionalText(500),
});

export type AlbumDetailsInput = z.input<typeof albumDetailsSchema>;

export const listQuerySchema = z.object({
  order: z.enum(["newest", "oldest"]),
  offset: z.number().int().min(0).max(100000),
  albumId: uuid.nullable(),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

export const idSchema = uuid;
export const idListSchema = z.array(uuid).min(1).max(100);

/** Memories to translate for the reader, a few at a time. */
export const translateRequestSchema = z.object({
  ids: z.array(uuid).min(1).max(12),
  locale: z.enum(["en", "fr"]),
});

export type TranslateRequest = z.input<typeof translateRequestSchema>;
