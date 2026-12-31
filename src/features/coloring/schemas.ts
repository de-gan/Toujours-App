import { z } from "zod";
import { PRESET_IDS } from "./convert/convert";
import { ILLUSTRATION_IDS, PATH_MAX, REGIONS_MAX, THUMB_MAX, TITLE_MAX } from "./constants";

const unit = z.number().min(0).max(1000);

/** A page's drawing. Paths may hold only the commands our own tracer writes. */
export const pageSchema = z
  .object({
    w: z.number().int().min(100).max(1000),
    h: z.number().int().min(100).max(1000),
    palette: z.array(z.string().regex(/^#[0-9a-f]{6}$/)).min(2).max(40),
    regions: z
      .array(
        z.object({
          c: z.number().int().min(0),
          d: z.string().max(PATH_MAX).regex(/^M[MLQZ0-9 .-]+Z$/),
          x: unit,
          y: unit,
          r: z.number().min(0).max(1000),
        }),
      )
      .min(2)
      .max(REGIONS_MAX),
  })
  .refine((page) => page.regions.every((region) => region.c < page.palette.length));

export const workIdSchema = z.uuid();
export const illustrationSchema = z.enum(ILLUSTRATION_IDS);

const areas = z.array(z.number().int().min(0).max(REGIONS_MAX)).max(REGIONS_MAX);
export const fillSchema = z.object({ id: z.uuid(), round: z.number().int().min(1), add: areas, remove: areas });
export type FillInput = z.infer<typeof fillSchema>;

const extension = z.enum(["webp", "jpg"]).nullable().optional();
export const savePageSchema = z.object({
  title: z.string().trim().min(1).max(TITLE_MAX),
  preset: z.enum(PRESET_IDS),
  page: pageSchema,
  thumb: z.string().max(THUMB_MAX).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/),
  /** Color it together from the start. */
  share: z.boolean(),
  /** The original, when the person keeps it with the page. */
  photo: z
    .object({
      path: z.string().min(1).max(300),
      derivatives: z.object({ thumb: extension, display: extension }),
      metadata: z.object({
        width: z.number().int().positive().max(100_000).optional(),
        height: z.number().int().positive().max(100_000).optional(),
      }),
    })
    .nullable(),
});
export type SavePageInput = z.input<typeof savePageSchema>;

/** What the colouring functions return (coloring_state in the migration). */
export const stateSchema = z.object({
  id: z.uuid(),
  filled: z.array(z.number().int()),
  round: z.number().int(),
  version: z.number().int(),
  shared: z.boolean(),
  completedAt: z.string().nullable(),
});
