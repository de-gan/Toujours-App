/**
 * The world as world_state() and every world action return it, parsed.
 *
 * The database is the authority: nothing here computes growth, prices or
 * rewards. Parsing only makes sure the page gets what it can draw. A row
 * naming a catalog id this version doesn't know (the database can be a
 * migration ahead of the deployed app) is skipped, never an error.
 */
import { z } from "zod";
import {
  ACHIEVEMENT_IDS,
  CELESTIAL_IDS,
  CHALLENGE_IDS,
  CONSTELLATION_HUES,
  COSMETIC_IDS,
  COTTAGE_COLOUR_IDS,
  DAILY_ACTIVITIES,
  DECOR_IDS,
  DISCOVERY_IDS,
  EVENT_KINDS,
  FINISH_IDS,
  FINISH_SLOTS,
  FURNISHING_IDS,
  FURNISHING_LAYERS,
  LOCATION_IDS,
  PHASES,
  PLOT_IDS,
  PROJECT_IDS,
  ROOM_IDS,
  SLOT_IDS,
  SPECIES_IDS,
  SPOT_IDS,
  WEATHER,
  STAR_CATEGORIES,
  STAR_SOURCES,
  STAR_STYLES,
  SWATCH_IDS,
  MATERIAL_PARTS,
  BOUQUET_IDS,
  KEEPSAKE_IDS,
  GROVE_SPOT_IDS,
  GROVE_CREATURE_IDS,
  GROVE_MOMENT_IDS,
  GROVE_MOMENT_KINDS,
  GROVE_PLACE_IDS,
  GROVE_SECRET_IDS,
  HEARTWOOD_MILESTONE_IDS,
  HEARTWOOD_SOURCE_IDS,
  HEARTWOOD_STAGES,
  isSpeciesId,
  type HeartwoodStage,
} from "./constants";

/** Items that fail their schema (an unknown id, a newer shape) are dropped. */
function lenientArray<T extends z.ZodType>(item: T) {
  return z.array(z.unknown()).transform((items) =>
    items.flatMap((value) => {
      const parsed = item.safeParse(value);
      return parsed.success ? [parsed.data as z.output<T>] : [];
    }),
  );
}

/** Only the ids this version knows, from a list of ids. */
function knownIds<T extends readonly [string, ...string[]]>(ids: T) {
  return lenientArray(z.enum(ids));
}

const id = z.uuid();
const userId = z.uuid().nullable();
const timestamp = z.string().min(1);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const count = z.number().int().nonnegative();

const reward = z.object({
  xp: count.optional(),
  dew: count.optional(),
  star: z.object({ special: z.boolean(), style: z.enum(STAR_STYLES) }).optional(),
});

const plant = z.object({
  id,
  plot_id: z.enum(PLOT_IDS),
  slot: count,
  species_id: z.enum(SPECIES_IDS),
  planted_by: userId,
  planted_at: timestamp,
  care: count,
  effective_care: count,
  stage: z.number().int().min(0).max(3),
  stage_at: timestamp,
  watered_today: z.boolean(),
  watered_by: userId,
  /** What the next stage needs: this much care, and to be planted since ready_at. Null when fully grown. */
  next: z.object({ stage: z.number().int().min(1).max(3), care: count, ready_at: timestamp }).nullable(),
});

const decoration = z.object({
  id,
  decor_id: z.enum(DECOR_IDS),
  slot_id: z.enum(SLOT_IDS).nullable(),
  acquired_by: userId,
  acquired_at: timestamp,
  placed_by: userId,
  placed_at: timestamp.nullable(),
});

const star = z.object({
  id,
  source: z.enum(STAR_SOURCES),
  source_id: z.string(),
  special: z.boolean(),
  style: z.enum(STAR_STYLES),
  /** Special stars only; an unknown category reads as none. */
  category: z.enum(STAR_CATEGORIES).nullable().optional().transform((v) => v ?? null).catch(null),
  image_media_id: id.nullable().optional().transform((v) => v ?? null),
  title: z.string().nullable(),
  description: z.string().nullable(),
  star_date: date.nullable(),
  message: z.string().nullable(),
  message_by: userId,
  x: z.number().int().nullable(),
  y: z.number().int().nullable(),
  constellation_id: id.nullable(),
  earned_at: timestamp,
  updated_by: userId.optional().transform((v) => v ?? null),
  updated_at: timestamp,
});

const constellation = z.object({
  id,
  name: z.string(),
  description: z.string().nullable(),
  dated: date.nullable(),
  hue: z.enum(CONSTELLATION_HUES).catch("gold"),
  created_by: userId,
  created_at: timestamp,
  updated_at: timestamp,
});

/**
 * A piece of furniture the world owns: in a room (on the floor, a rug, the
 * wall, a spot on something or a fixture's shelf, the window) or stored
 * (room null). Materials it doesn't name are its originals.
 */
const furnishing = z.object({
  id,
  type: z.enum(FURNISHING_IDS),
  room: z.enum(ROOM_IDS).nullable(),
  layer: z.enum(FURNISHING_LAYERS).nullable(),
  col: z.number().int().nullable(),
  row: z.number().int().nullable(),
  flipped: z.boolean(),
  parent: id.nullable(),
  shelf: z.string().nullable(),
  spot: z.number().int().nullable(),
  materials: z.partialRecord(z.enum(MATERIAL_PARTS), z.enum(SWATCH_IDS)).catch({}),
  by: userId,
  at: timestamp,
  placed_by: userId,
  placed_at: timestamp.nullable(),
  /** Where its actions stand (house_use): {"on": true}, {"tea": until}, {"places": {user: option}}. */
  state: z.record(z.string(), z.unknown()).catch({}).optional().transform((v) => v ?? {}),
  /** A vessel's flowers, one species per stem. */
  flowers: z
    .array(z.string())
    .catch([])
    .optional()
    .transform((v) => (v ?? []).filter(isSpeciesId)),
  flowers_by: userId.optional().transform((v) => v ?? null),
  flowers_at: timestamp.nullable().optional().transform((v) => v ?? null),
});

/** A note on the board: its words, and once translated, the same in the other language. */
const note = z.object({
  id,
  by: userId,
  body: z.string(),
  at: timestamp,
  edited_at: timestamp,
  seen_at: timestamp.nullable(),
  locale: z.enum(["en", "fr"]).nullable().catch(null),
  translation: z.object({ locale: z.enum(["en", "fr"]), body: z.string() }).nullable().catch(null),
});

/** A room's arrangement as house_arrange saved it (also each room's `previous`). */
const placement = z.object({
  id,
  layer: z.enum(FURNISHING_LAYERS),
  col: z.number().int().nullable(),
  row: z.number().int().nullable(),
  flipped: z.boolean(),
  parent: id.nullable(),
  shelf: z.string().nullable(),
  spot: z.number().int().nullable(),
  materials: z.partialRecord(z.enum(MATERIAL_PARTS), z.enum(SWATCH_IDS)).catch({}),
});

const EMPTY_HOUSE = {
  rooms: [],
  progress: [],
  available: [],
  finishes: [],
  finishes_open: [],
  furnishings: [],
  furnishings_open: [],
  swatches_open: [],
  notes: [],
};

/**
 * The house: each room (whether open, its lamp and fire), the renovation
 * steps done (ready or still drying), the steps either of you could do now,
 * and the finish on each restored surface. Missing before the house existed.
 */
const house = z
  .object({
    rooms: lenientArray(
      z.object({
        id: z.enum(ROOM_IDS),
        open: z.boolean(),
        lamp_on: z.boolean(),
        lamp_by: userId,
        lamp_at: timestamp.nullable(),
        fire_by: userId,
        fire_until: timestamp.nullable(),
        /** The arrangement's version (the editor saves against it) and the one before the last save. */
        version: count.catch(0),
        previous: lenientArray(placement).catch([]),
        /** Its fixtures (house_set): {"window": true, "mood": "cozy"}. */
        state: z.record(z.string(), z.unknown()).catch({}).optional().transform((v) => v ?? {}),
      }),
    ),
    progress: lenientArray(
      z.object({ project: z.enum(PROJECT_IDS), by: userId, at: timestamp, ready_at: timestamp, ready: z.boolean() }),
    ),
    available: knownIds(PROJECT_IDS),
    finishes: lenientArray(
      z.object({ room: z.enum(ROOM_IDS), slot: z.enum(FINISH_SLOTS), id: z.enum(FINISH_IDS), by: userId, at: timestamp }),
    ),
    finishes_open: knownIds(FINISH_IDS),
    /** Absent before furnishing existed. */
    furnishings: lenientArray(furnishing).catch([]).optional().transform((v) => v ?? []),
    furnishings_open: knownIds(FURNISHING_IDS).catch([]).optional().transform((v) => v ?? []),
    swatches_open: knownIds(SWATCH_IDS).catch([]).optional().transform((v) => v ?? []),
    /** The board's notes, newest first (the latest twelve). */
    notes: lenientArray(note).catch([]).optional().transform((v) => v ?? []),
  })
  .catch(EMPTY_HOUSE);

/**
 * The Heartwood, once it has opened (null before). Its growth is the
 * database's and never sent: only the stage, the changes reached (each
 * permanent, with whose action it came with), whether the next stage is
 * near, today's lights, the Grove's find and who helped lately.
 */
const heartwood = z
  .object({
    opened_at: timestamp,
    opened_by: userId,
    /** Days since it opened, on the space's calendar. */
    days: count,
    stage: z
      .number()
      .int()
      .refine((value): value is HeartwoodStage => (HEARTWOOD_STAGES as readonly number[]).includes(value))
      .transform((value) => value as HeartwoodStage),
    stage_at: timestamp,
    near: z.boolean(),
    milestones: lenientArray(z.object({ id: z.enum(HEARTWOOD_MILESTONE_IDS), by: userId, at: timestamp })),
    lights: lenientArray(z.object({ by: userId, at: timestamp })),
    /** Like the Meadow's: what and where, while it is out, and whether one of you found it. */
    find: z
      .object({
        id: z.enum(DISCOVERY_IDS),
        spot: z.enum(GROVE_SPOT_IDS),
        phases: knownIds(PHASES),
        found: z.boolean(),
        found_by: userId,
        found_at: timestamp.nullable(),
      })
      .nullable()
      .catch(null),
    recent: lenientArray(z.object({ source: z.enum(HEARTWOOD_SOURCE_IDS), by: userId, at: timestamp })),
    /** Today's moments, the same for both of you; `done`: who did each (each of you once). A visitor's id is its creature's. */
    moments: lenientArray(
      z.object({
        id: z.enum([...GROVE_MOMENT_IDS, ...GROVE_CREATURE_IDS]),
        kind: z.enum(GROVE_MOMENT_KINDS),
        spot: z.enum(GROVE_PLACE_IDS),
        phases: knownIds(PHASES),
        done: lenientArray(z.object({ by: userId, at: timestamp })),
      }),
    )
      .optional()
      .transform((value) => value ?? []),
    /** The creatures you have met: who first, and how often between you. */
    creatures: lenientArray(z.object({ id: z.enum(GROVE_CREATURE_IDS), by: userId, at: timestamp, count }))
      .optional()
      .transform((value) => value ?? []),
    /** Secrets waiting (their milestone reached) or found. */
    secrets: lenientArray(
      z.object({
        id: z.enum(GROVE_SECRET_IDS),
        spot: z.enum(GROVE_PLACE_IDS),
        phases: knownIds(PHASES),
        found: z.boolean(),
        found_by: userId,
        found_at: timestamp.nullable(),
      }),
    )
      .optional()
      .transform((value) => value ?? []),
  })
  .nullable()
  .catch(null);

export const worldEventSchema = z.object({
  id: z.number().int(),
  kind: z.enum(EVENT_KINDS),
  actor_id: userId,
  subject: z.string().nullable(),
  data: z.record(z.string(), z.unknown()),
  version: z.number().int(),
  created_at: timestamp,
});

export const worldStateSchema = z.object({
  world: z.object({
    level: z.number().int().min(1),
    xp: count,
    dewdrops: count,
    version: z.number().int().nonnegative(),
    arrangement_version: count,
    sky_version: count,
    level_xp: count,
    /** Null at the highest level. */
    next_level_xp: count.nullable(),
    created_at: timestamp,
    /** The cosmetic in use in each slot; none means the original look. */
    cosmetics: z
      .object({ cottage: z.enum(COTTAGE_COLOUR_IDS).optional().catch(undefined) })
      .optional()
      .transform((value) => value ?? {})
      .catch({}),
  }),
  time: z.object({
    timezone: z.string(),
    today: date,
    next_day_at: timestamp,
    week_start: date,
    week_ends_at: timestamp,
    phase: z.enum(PHASES),
    next_phase_at: timestamp,
    /** Cosmetic weather, the same for both of you, and when it next changes. */
    weather: z
      .object({ kind: z.enum(WEATHER), next_at: timestamp })
      .nullable()
      .optional()
      .transform((value) => value ?? null)
      .catch(null),
  }),
  today: z.object({
    activities: lenientArray(
      z.object({ activity: z.enum(DAILY_ACTIVITIES), user_id: userId, completed_at: timestamp }),
    ),
    dew_available: count,
    /**
     * The day's hidden thing: what and where (the scene draws it there while
     * it is out, in its phases), and whether one of you found it already.
     * Null when the database has none, or names one this version can't draw.
     */
    discovery: z
      .object({
        id: z.enum(DISCOVERY_IDS),
        spot: z.enum(SPOT_IDS),
        phases: knownIds(PHASES),
        found: z.boolean(),
        found_by: userId,
        found_at: timestamp.nullable(),
      })
      .nullable()
      .optional()
      .transform((value) => value ?? null)
      .catch(null),
    /**
     * What crosses the sky today, if anything, and where (sky units), and
     * whether one of you found it. Null on quiet nights.
     */
    celestial: z
      .object({
        id: z.enum(CELESTIAL_IDS),
        x: z.number().int().min(0).max(10_000),
        y: z.number().int().min(0).max(10_000),
        found: z.boolean(),
        found_by: userId,
        found_at: timestamp.nullable(),
      })
      .nullable()
      .optional()
      .transform((value) => value ?? null)
      .catch(null),
    /**
     * Today's puzzle and its board (the same all day, for both of you), and
     * whether one of you solved it. Null when this version can't draw it.
     */
    minigame: z
      .discriminatedUnion("id", [
        z.object({
          id: z.literal("flower-pairs"),
          board: z.object({ cards: z.array(z.enum(SPECIES_IDS)).min(2) }),
          done: z.boolean(),
          done_by: userId,
          done_at: timestamp.nullable(),
        }),
        z.object({
          id: z.literal("seed-sort"),
          board: z.object({ kinds: z.array(z.enum(SPECIES_IDS)).min(1), seeds: z.array(z.enum(SPECIES_IDS)).min(1) }),
          done: z.boolean(),
          done_by: userId,
          done_at: timestamp.nullable(),
        }),
      ])
      .nullable()
      .optional()
      .transform((value) => value ?? null)
      .catch(null),
  }),
  week: z
    .object({
      week_start: date,
      template_id: z.enum(CHALLENGE_IDS),
      metric: z.string(),
      target: z.number().int().positive(),
      progress: count,
      contributions: z.record(z.string(), count),
      completed_at: timestamp.nullable(),
      reward,
    })
    .nullable()
    // A challenge this version doesn't know is not shown.
    .catch(null),
  unlocked: z.object({
    locations: knownIds(LOCATION_IDS),
    plots: knownIds(PLOT_IDS),
    slots: knownIds(SLOT_IDS),
    species: knownIds(SPECIES_IDS),
    decorations: knownIds(DECOR_IDS),
  }),
  plants: lenientArray(plant),
  decorations: lenientArray(decoration),
  inventory: lenientArray(z.object({ species_id: z.enum(SPECIES_IDS), quantity: z.number().int().positive() })),
  counters: z.record(z.string(), count),
  achievements: lenientArray(
    z.object({ id: z.enum(ACHIEVEMENT_IDS), unlocked_at: timestamp, unlocked_by: userId }),
  ),
  collection: lenientArray(
    z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("species"), item_id: z.enum(SPECIES_IDS), first_at: timestamp, first_by: userId, count }),
      z.object({ kind: z.literal("decor"), item_id: z.enum(DECOR_IDS), first_at: timestamp, first_by: userId, count }),
      z.object({ kind: z.literal("discovery"), item_id: z.enum(DISCOVERY_IDS), first_at: timestamp, first_by: userId, count }),
      z.object({ kind: z.literal("celestial"), item_id: z.enum(CELESTIAL_IDS), first_at: timestamp, first_by: userId, count }),
      z.object({ kind: z.literal("bouquet"), item_id: z.enum(BOUQUET_IDS), first_at: timestamp, first_by: userId, count }),
      z.object({ kind: z.literal("keepsake"), item_id: z.enum(KEEPSAKE_IDS), first_at: timestamp, first_by: userId, count }),
      z.object({ kind: z.literal("creature"), item_id: z.enum(GROVE_CREATURE_IDS), first_at: timestamp, first_by: userId, count }),
      z.object({ kind: z.literal("secret"), item_id: z.enum(GROVE_SECRET_IDS), first_at: timestamp, first_by: userId, count }),
    ]),
  ),
  stars: lenientArray(star),
  constellations: lenientArray(constellation),
  links: lenientArray(z.object({ constellation_id: id, a: id, b: id })),
  events: lenientArray(worldEventSchema),
  cosmetics_owned: knownIds(COSMETIC_IDS).optional().transform((value) => value ?? []),
  house: house.optional().transform((value) => value ?? EMPTY_HOUSE),
  heartwood: heartwood.optional().transform((value) => value ?? null),
});

export type WorldState = z.output<typeof worldStateSchema>;
export type WorldPlant = WorldState["plants"][number];
export type WorldDecoration = WorldState["decorations"][number];
export type WorldStar = WorldState["stars"][number];
export type WorldConstellation = WorldState["constellations"][number];
export type WorldEvent = z.output<typeof worldEventSchema>;
export type WorldWeek = NonNullable<WorldState["week"]>;
export type WorldDiscovery = NonNullable<WorldState["today"]["discovery"]>;
export type WorldCelestial = NonNullable<WorldState["today"]["celestial"]>;
export type WorldLink = WorldState["links"][number];
export type WorldMinigame = NonNullable<WorldState["today"]["minigame"]>;
export type WorldHouse = WorldState["house"];
export type WorldRoom = WorldHouse["rooms"][number];
export type WorldProgress = WorldHouse["progress"][number];
export type WorldFurnishing = WorldHouse["furnishings"][number];
export type WorldPlacement = z.output<typeof placement>;
export type WorldNote = WorldHouse["notes"][number];
export type WorldHeartwood = NonNullable<WorldState["heartwood"]>;

/** A row of the dewdrop ledger, as members can read it. */
export const ledgerEntrySchema = z.object({
  id: z.number().int(),
  actor_id: userId,
  dew: z.number().int(),
  xp: count,
  reason: z.string(),
  ref: z.string().nullable(),
  created_at: timestamp,
});
export type LedgerEntry = z.output<typeof ledgerEntrySchema>;

/** A past week's challenge. */
export const pastWeekSchema = z.object({
  week_start: date,
  template_id: z.enum(CHALLENGE_IDS),
  target: z.number().int().positive(),
  progress: count,
  contributions: z.record(z.string(), count),
  completed_at: timestamp.nullable(),
});
export type PastWeek = z.output<typeof pastWeekSchema>;

export const historySchema = lenientArray(worldEventSchema);

/** Parses what a world function returned; null if it isn't a world. */
export function parseWorldState(value: unknown): WorldState | null {
  const parsed = worldStateSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Whether `next` is at least as new as `current` (live re-reads can arrive out of order). */
export const isNewer = (current: WorldState | null, next: WorldState): boolean =>
  !current || next.world.version >= current.world.version;
