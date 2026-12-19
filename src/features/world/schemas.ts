/**
 * What world actions accept from the browser. Only choices: which plant,
 * which slot, which seed, which decoration, where stars sit. Never amounts,
 * rewards or outcomes: the database decides those. The database checks
 * everything again; these give clear answers early.
 */
import { z } from "zod";
import {
  CELESTIAL_IDS,
  CONSTELLATION_HUES,
  COSMETIC_IDS,
  COSMETIC_SLOTS,
  DECOR_IDS,
  LIMITS,
  PLOT_IDS,
  SKY_SIZE,
  SLOT_IDS,
  SPECIAL_STYLES,
  SPECIES_IDS,
  SPOT_IDS,
  STAR_CATEGORIES,
} from "./constants";

const optionalText = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((value) => value.trim())
    .refine((value) => value.length <= max)
    .nullable();

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && value >= "1900-01-01" && value <= "2200-12-31")
  .nullable();

const slot = z.number().int().min(0).max(11);

export const plantSchema = z.object({ plot: z.enum(PLOT_IDS), slot, species: z.enum(SPECIES_IDS) });
export const plantIdSchema = z.object({ plant: z.uuid() });
export const moveSchema = z.object({ plant: z.uuid(), plot: z.enum(PLOT_IDS), slot });
export const buySchema = z.object({ decor: z.enum(DECOR_IDS) });
export const discoverSchema = z.object({ spot: z.enum(SPOT_IDS) });

export const arrangeSchema = z.object({
  version: z.number().int().nonnegative(),
  changes: z
    .array(z.object({ id: z.uuid(), slot: z.enum(SLOT_IDS).nullable() }))
    .min(1)
    .max(LIMITS.arrangeChanges)
    .refine((list) => new Set(list.map((change) => change.id)).size === list.length)
    .refine((list) => {
      const slots = list.flatMap((change) => (change.slot ? [change.slot] : []));
      return new Set(slots).size === slots.length;
    }),
});

/** The star as the form last saw it: a newer change by the partner refuses the edit. */
const expected = z.string().min(1).max(40).refine((value) => !Number.isNaN(Date.parse(value)));

export const editStarSchema = z.object({
  star: z.uuid(),
  title: optionalText(LIMITS.starTitle),
  description: optionalText(LIMITS.starDescription),
  date: isoDate,
  message: optionalText(LIMITS.starMessage),
  /** Special stars only (the database refuses them on ordinary ones). */
  category: z.enum(STAR_CATEGORIES).nullable(),
  style: z.enum(SPECIAL_STYLES).nullable(),
  expected,
});

const uploadedPhoto = z.object({
  path: z.string().min(1).max(300),
  derivatives: z.object({ thumb: z.enum(["webp", "jpg"]).optional(), display: z.enum(["webp", "jpg"]).optional() }),
  metadata: z.object({ width: z.number().int().positive().max(100_000).optional(), height: z.number().int().positive().max(100_000).optional() }),
});

export const starImageSchema = z.object({
  star: z.uuid(),
  /** A photo just uploaded to your own folder, or null to take the picture off. */
  photo: uploadedPhoto.nullable(),
  expected,
});

export const editConstellationSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(LIMITS.constellationName),
  description: optionalText(LIMITS.constellationDescription),
  dated: isoDate,
  hue: z.enum(CONSTELLATION_HUES),
  expected,
});

export const celestialSchema = z.object({ id: z.enum(CELESTIAL_IDS) });

const coordinate = z.number().finite().min(0).max(SKY_SIZE);

export const skySchema = z
  .object({
    version: z.number().int().nonnegative(),
    stars: z
      .array(z.object({ id: z.uuid(), x: coordinate, y: coordinate, constellation_id: z.uuid().nullable() }))
      .max(1000),
    constellations: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string().trim().min(1).max(LIMITS.constellationName),
          description: optionalText(LIMITS.constellationDescription),
          dated: isoDate,
          hue: z.enum(CONSTELLATION_HUES),
        }),
      )
      .max(LIMITS.constellations),
    links: z.array(z.object({ constellation_id: z.uuid(), a: z.uuid(), b: z.uuid() })).max(2400),
  })
  .refine((sky) => new Set(sky.stars.map((s) => s.id)).size === sky.stars.length)
  .refine((sky) => new Set(sky.constellations.map((c) => c.id)).size === sky.constellations.length)
  .refine((sky) => sky.links.every((link) => link.a !== link.b));

export const historySchema = z.object({
  before: z.number().int().positive().nullable(),
  limit: z.number().int().min(1).max(100).default(LIMITS.historyPage),
});

/**
 * Today's puzzle, solved: what was done, never a "solved" flag. Shapes only;
 * the database replays the answer against its own board.
 */
export const playSchema = z.discriminatedUnion("game", [
  z.object({ game: z.literal("flower-pairs"), answer: z.object({ flips: z.array(z.number().int().min(0).max(99)).max(400) }) }),
  z.object({ game: z.literal("seed-sort"), answer: z.object({ pots: z.array(z.enum(SPECIES_IDS)).max(40) }) }),
]);

export const cosmeticSchema = z.object({ id: z.enum(COSMETIC_IDS) });
export const useCosmeticSchema = z.object({ slot: z.enum(COSMETIC_SLOTS), id: z.enum(COSMETIC_IDS).nullable() });

export const ledgerSchema = z.object({
  before: z.number().int().positive().nullable(),
  limit: z.number().int().min(1).max(100).default(LIMITS.historyPage),
});

export type PlayInput = z.input<typeof playSchema>;
export type UseCosmeticInput = z.input<typeof useCosmeticSchema>;
export type LedgerInput = z.input<typeof ledgerSchema>;
export type PlantInput = z.input<typeof plantSchema>;
export type MoveInput = z.input<typeof moveSchema>;
export type ArrangeInput = z.input<typeof arrangeSchema>;
export type EditStarInput = z.input<typeof editStarSchema>;
export type StarImageInput = z.input<typeof starImageSchema>;
export type EditConstellationInput = z.input<typeof editConstellationSchema>;
export type SkyInput = z.input<typeof skySchema>;
export type HistoryInput = z.input<typeof historySchema>;
