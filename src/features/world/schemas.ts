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
  COTTAGE_COLOUR_IDS,
  DECOR_IDS,
  FURNISHING_IDS,
  FURNISHING_LAYERS,
  LIMITS,
  MATERIAL_PARTS,
  SWATCH_IDS,
  PLOT_IDS,
  SKY_SIZE,
  SLOT_IDS,
  SPECIAL_STYLES,
  GROVE_SPOT_IDS,
  GROVE_CREATURE_IDS,
  GROVE_MOMENT_IDS,
  GROVE_SECRET_IDS,
  SPECIES_IDS,
  SPOT_IDS,
  STAR_CATEGORIES,
  FINISH_IDS,
  FINISH_SLOTS,
  PROJECT_IDS,
  ROOM_IDS,
  ACTION_KEYS,
  ACTION_OPTIONS,
  KEEPSAKE_IDS,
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

/** The Grove’s find of the day, at one of its spots. */
export const groveFindSchema = z.object({ spot: z.enum(GROVE_SPOT_IDS) });
/** One of today's moments (a visitor's id is its creature's); the server decides whether it is today's and out now. */
export const groveMomentSchema = z.object({ id: z.enum([...GROVE_MOMENT_IDS, ...GROVE_CREATURE_IDS]) });
export const groveSecretSchema = z.object({ id: z.enum(GROVE_SECRET_IDS) });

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
  /** heartwood: only its own star keeps it (the database refuses it for another). */
  style: z.enum([...SPECIAL_STYLES, "heartwood"]).nullable(),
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
export const useCosmeticSchema = z.object({ slot: z.literal("cottage"), id: z.enum(COTTAGE_COLOUR_IDS).nullable() });

export const ledgerSchema = z.object({
  before: z.number().int().positive().nullable(),
  limit: z.number().int().min(1).max(100).default(LIMITS.historyPage),
});

/** The house: a renovation step, a finish for a room's surface (null: as restored), the lamp, the fire. */
export const restoreSchema = z.object({ project: z.enum(PROJECT_IDS) });
export const finishSchema = z.object({ room: z.enum(ROOM_IDS), slot: z.enum(FINISH_SLOTS), id: z.enum(FINISH_IDS).nullable() });
export const lampSchema = z.object({ room: z.enum(ROOM_IDS), on: z.boolean() });
export const roomSchema = z.object({ room: z.enum(ROOM_IDS) });

/** Furnishing: a piece to buy; a room's whole arrangement, saved against its version. */
export const furnishingSchema = z.object({ type: z.enum(FURNISHING_IDS) });
const cellIndex = z.number().int().min(0).max(40).nullable();
export const arrangeRoomSchema = z.object({
  room: z.enum(ROOM_IDS),
  version: z.number().int().nonnegative(),
  items: z
    .array(
      z.object({
        id: z.uuid(),
        layer: z.enum(FURNISHING_LAYERS),
        col: cellIndex,
        row: cellIndex,
        flipped: z.boolean(),
        parent: z.uuid().nullable(),
        shelf: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/).nullable(),
        spot: z.number().int().min(0).max(9).nullable(),
        materials: z.partialRecord(z.enum(MATERIAL_PARTS), z.enum(SWATCH_IDS)),
      }),
    )
    .max(LIMITS.roomPieces),
});

/**
 * Life in the house: switching or choosing on a piece (house_use) or a room
 * (house_set). A value is true/false, an option, or null (back to as it was).
 * Flowers in a vessel; a keepsake found; a note on the board.
 */
const actionValue = z.union([z.boolean(), z.enum(ACTION_OPTIONS), z.null()]);
export const useSchema = z.object({ piece: z.uuid(), key: z.enum(ACTION_KEYS), value: actionValue });
export const roomSetSchema = z.object({ room: z.enum(ROOM_IDS), key: z.enum(ACTION_KEYS), value: actionValue });
export const flowersSchema = z.object({ piece: z.uuid(), stems: z.array(z.enum(SPECIES_IDS)).max(12) });
export const keepsakeSchema = z.object({ id: z.enum(KEEPSAKE_IDS) });
export const noteWriteSchema = z.object({ id: z.uuid().nullable(), body: z.string().trim().min(1).max(LIMITS.note) });
export const noteIdSchema = z.object({ id: z.uuid() });

export type UseInput = z.input<typeof useSchema>;
export type RoomSetInput = z.input<typeof roomSetSchema>;
export type FlowersInput = z.input<typeof flowersSchema>;
export type NoteWriteInput = z.input<typeof noteWriteSchema>;
export type FinishInput = z.input<typeof finishSchema>;
export type LampInput = z.input<typeof lampSchema>;
export type ArrangeRoomInput = z.input<typeof arrangeRoomSchema>;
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
