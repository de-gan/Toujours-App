/**
 * The world's catalog as the garden shows it: what each seed and decoration
 * costs, where it may go and what unlocks it. Read from the database's
 * catalog tables (readable by members), so prices and rules are never
 * repeated in the app. The page uses this only to explain and to grey out
 * choices early; every action is checked again by the database.
 */
import { z } from "zod";
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_IDS,
  CELESTIAL_IDS,
  CHALLENGE_IDS,
  COSMETIC_IDS,
  COSMETIC_SLOTS,
  DECOR_IDS,
  LOCATION_IDS,
  MINIGAME_IDS,
  PHASES,
  STAR_STYLES,
  DISCOVERY_IDS,
  FINISH_SLOTS,
  FURNISHING_CATEGORIES,
  FURNISHING_IDS,
  FURNISHING_LAYERS,
  MATERIAL_FAMILIES,
  MATERIAL_PARTS,
  SWATCH_IDS,
  type FurnishingId,
  type SwatchId,
  ACTION_KINDS,
  BOUQUET_IDS,
  FURNISHING_FEATURES,
  KEEPSAKE_IDS,
  type BouquetId,
  type KeepsakeId,
  HOUSE_AREAS,
  HOUSE_CATEGORIES,
  PLOT_IDS,
  PROJECT_IDS,
  ROOM_IDS,
  RARITIES,
  SLOT_IDS,
  SPECIES_IDS,
  type AchievementId,
  type CelestialId,
  type CosmeticId,
  type LocationId,
  type DecorId,
  type DiscoveryId,
  type PlotId,
  type ProjectId,
  type RoomId,
  type Rarity,
  type SlotId,
  type SpeciesId,
} from "./constants";

const requirement = z
  .object({
    level: z.number().int().positive().optional(),
    achievements: z.array(z.string()).optional(),
    /** Renovation steps, done (and ready). */
    projects: z.array(z.string()).optional(),
    /** Finds, in the collection. */
    discoveries: z.array(z.string()).optional(),
    /** Months of the year (1–12), the space's own calendar: seasonal pieces. */
    months: z.array(z.number().int().min(1).max(12)).optional(),
  })
  .catch({});

export type Requirement = {
  level?: number;
  achievements?: AchievementId[] | string[];
  projects?: ProjectId[] | string[];
  discoveries?: string[];
  months?: number[];
};

const speciesRow = z.object({
  id: z.enum(SPECIES_IDS),
  category: z.string(),
  rarity: z.enum(RARITIES),
  seed_cost: z.number().int().nonnegative(),
  plot_kinds: z.array(z.string()),
  stages: z.array(z.object({ care: z.number().int(), hours: z.number().int() })),
  care_per_water: z.number().int().nonnegative(),
  requirement,
  sort: z.number().int(),
});

const decorRow = z.object({
  id: z.enum(DECOR_IDS),
  category: z.string(),
  rarity: z.enum(RARITIES),
  cost: z.number().int().nonnegative(),
  requirement,
  sort: z.number().int(),
});

const plotRow = z.object({
  id: z.enum(PLOT_IDS),
  kind: z.string(),
  capacity: z.number().int().positive(),
  requirement,
});

const slotRow = z.object({ id: z.enum(SLOT_IDS), accepts: z.array(z.string()), requirement });

const reward = z
  .object({
    xp: z.number().int().nonnegative().optional(),
    dew: z.number().int().nonnegative().optional(),
    star: z.object({ special: z.boolean(), style: z.enum(STAR_STYLES) }).optional().catch(undefined),
  })
  .catch({});

export type Reward = z.output<typeof reward>;

const discoveryRow = z.object({
  id: z.enum(DISCOVERY_IDS),
  location_id: z.enum(LOCATION_IDS).catch("meadow"),
  rarity: z.enum(RARITIES),
  phases: z.array(z.enum(PHASES)).catch([...PHASES]),
  reward,
  requirement,
  seed: z.enum(SPECIES_IDS).nullable().catch(null),
  sort: z.number().int().catch(0),
});

const achievementRow = z.object({
  id: z.enum(ACHIEVEMENT_IDS),
  counter: z.string(),
  threshold: z.number().int().positive(),
  reward,
  secret: z.boolean(),
  sort: z.number().int(),
  category: z.enum(ACHIEVEMENT_CATEGORIES).catch("world"),
});

const levelRow = z.object({ level: z.number().int().positive(), xp_required: z.number().int().nonnegative(), reward });

const locationRow = z.object({ id: z.enum(LOCATION_IDS), requirement, sort: z.number().int() });

const minigameRow = z.object({ id: z.enum(MINIGAME_IDS), reward, sort: z.number().int() });

const cosmeticRow = z.object({
  id: z.enum(COSMETIC_IDS),
  slot: z.enum(COSMETIC_SLOTS),
  cost: z.number().int().nonnegative(),
  requirement,
  sort: z.number().int(),
  /** House finishes: the rooms it may go in (null: any). */
  rooms: z.array(z.enum(ROOM_IDS)).nullable().optional().transform((v) => v ?? null).catch(null),
});

const cell = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
const plane = z.object({ cols: z.number().int().positive(), rows: z.number().int().positive() });

/**
 * A room's furnishing grids (world_rooms.grid): the floor and wall in cells,
 * the cells fixtures take (for good, or until a step is done), the fixtures'
 * shelves (mantel, sill, worktop) with their spots, whether curtains can
 * hang, and the step decorating opens with.
 */
const roomGrid = z
  .object({
    floor: plane,
    wall: plane,
    project: z.enum(PROJECT_IDS),
    window: z.boolean().catch(false),
    blocked: z.object({ floor: z.array(cell).catch([]), wall: z.array(cell).catch([]) }).catch({ floor: [], wall: [] }),
    until: z
      .array(z.object({ project: z.enum(PROJECT_IDS), floor: z.array(cell).catch([]), wall: z.array(cell).catch([]) }))
      .catch([]),
    shelves: z.record(z.string(), z.object({ spots: z.number().int().positive(), project: z.enum(PROJECT_IDS).nullable().catch(null) })).catch({}),
  })
  .nullable()
  .catch(null);

export type RoomGrid = NonNullable<z.output<typeof roomGrid>>;

/** What restoring a room's surfaces opens: a finish slot, the lamp, the fire, the stove. */
const SURFACE_KEYS = [...FINISH_SLOTS, "lamp", "fire", "stove"] as const;
export type SurfaceKey = (typeof SURFACE_KEYS)[number];

/**
 * What can be done to a piece or a room, by key (world_house_actions_valid):
 * a toggle, a timed toggle, a choice, or a choice each of you makes.
 */
const actionSpec = z.object({
  kind: z.enum(ACTION_KINDS),
  options: z.array(z.string()).optional(),
  hours: z.number().optional(),
  event: z.string().optional(),
  /** A room's fixture: the surface restored first. */
  needs: z.enum(["wall", "floor", "textile", "window", "lamp", "fire", "stove"]).optional(),
});
export type ActionSpec = z.output<typeof actionSpec>;
const actions = z.record(z.string(), actionSpec).catch({});

/** A vessel: how many stems, of which kinds of flower (species categories). */
const vessel = z.object({ stems: z.number().int().positive(), kinds: z.array(z.string()) }).nullable().catch(null);
export type Vessel = NonNullable<z.output<typeof vessel>>;

const roomRow = z.object({
  id: z.enum(ROOM_IDS),
  requirement,
  surfaces: z.partialRecord(z.enum(SURFACE_KEYS), z.enum(PROJECT_IDS)).catch({}),
  reward,
  sort: z.number().int(),
  /** Its furnishing grids; null before furnishing existed. */
  grid: roomGrid.optional().transform((v) => v ?? null),
  /** Its fixtures' actions: the window, the light. */
  actions: actions.optional().transform((v) => v ?? {}),
});

const projectRow = z.object({
  id: z.enum(PROJECT_IDS),
  area: z.enum(HOUSE_AREAS),
  category: z.enum(HOUSE_CATEGORIES),
  step: z.number().int().min(1),
  cost: z.number().int().nonnegative(),
  hours: z.number().int().nonnegative(),
  requirement,
  reward,
  sort: z.number().int(),
});

const swatchRow = z.object({ id: z.enum(SWATCH_IDS), family: z.enum(MATERIAL_FAMILIES), requirement, sort: z.number().int() });

const furnishingRow = z.object({
  id: z.enum(FURNISHING_IDS),
  category: z.enum(FURNISHING_CATEGORIES),
  layer: z.enum(FURNISHING_LAYERS),
  /** Cells across; cells deep (floor, rug) or high (wall). */
  w: z.number().int().positive(),
  d: z.number().int().positive(),
  /** Stands against the back wall. */
  backed: z.boolean(),
  /** Covers the lower row of the wall behind it. */
  tall: z.boolean(),
  /** Can face the other way. */
  flip: z.boolean(),
  /** Spots on it for small pieces. */
  surfaces: z.number().int().nonnegative(),
  /** Lit with the room's lamp. */
  glow: z.boolean(),
  materials: z.partialRecord(z.enum(MATERIAL_PARTS), z.enum(MATERIAL_FAMILIES)).catch({}),
  /** The rooms it may go in (null: any). */
  rooms: z.array(z.enum(ROOM_IDS)).nullable().catch(null),
  cost: z.number().int().nonnegative(),
  requirement,
  sort: z.number().int(),
  actions: actions.optional().transform((v) => v ?? {}),
  /** Flowers it holds, if any. */
  vessel: vessel.optional().transform((v) => v ?? null),
  features: z.array(z.enum(FURNISHING_FEATURES)).catch([]).optional().transform((v) => v ?? []),
});

/**
 * A bouquet recipe (world_bouquets.rule): species each at least once, at
 * least so many of some kinds, nothing but some species, stems, distinct
 * species, and the vessels it may be in.
 */
const bouquetRule = z.object({
  species: z.array(z.string()).optional(),
  categories: z.record(z.string(), z.number()).optional(),
  only: z.array(z.string()).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  distinct: z.number().optional(),
  vessels: z.array(z.string()).optional(),
});
export type BouquetRule = z.output<typeof bouquetRule>;

const bouquetRow = z.object({ id: z.enum(BOUQUET_IDS), rarity: z.enum(RARITIES), rule: bouquetRule, reward, secret: z.boolean(), sort: z.number().int() });
const keepsakeRow = z.object({
  id: z.enum(KEEPSAKE_IDS),
  room: z.enum(ROOM_IDS).nullable(),
  requirement,
  min_species: z.number().int().nonnegative(),
  reward,
  sort: z.number().int(),
});

const celestialRow = z.object({ id: z.enum(CELESTIAL_IDS), rarity: z.enum(RARITIES), reward, sort: z.number().int().catch(0) });

const challengeRow = z.object({ id: z.enum(CHALLENGE_IDS), metric: z.string(), target: z.number().int().positive(), reward });

export type SpeciesInfo = z.output<typeof speciesRow>;
export type DecorInfo = z.output<typeof decorRow>;
export type PlotInfo = z.output<typeof plotRow>;
export type SlotInfo = z.output<typeof slotRow>;
export type DiscoveryInfo = z.output<typeof discoveryRow>;
export type AchievementInfo = z.output<typeof achievementRow>;
export type LevelInfo = z.output<typeof levelRow>;
export type LocationInfo = z.output<typeof locationRow>;
export type MinigameInfo = z.output<typeof minigameRow>;
export type CosmeticInfo = z.output<typeof cosmeticRow>;
export type CelestialInfo = z.output<typeof celestialRow>;
export type ChallengeInfo = z.output<typeof challengeRow>;
export type RoomInfo = z.output<typeof roomRow>;
export type ProjectInfo = z.output<typeof projectRow>;
export type SwatchInfo = z.output<typeof swatchRow>;
export type FurnishingInfo = z.output<typeof furnishingRow>;
export type BouquetInfo = z.output<typeof bouquetRow>;
export type KeepsakeInfo = z.output<typeof keepsakeRow>;

export type WorldCatalog = {
  /** In catalog order. */
  species: SpeciesInfo[];
  decorations: DecorInfo[];
  speciesById: Partial<Record<SpeciesId, SpeciesInfo>>;
  decorById: Partial<Record<DecorId, DecorInfo>>;
  plots: Partial<Record<PlotId, PlotInfo>>;
  slots: Partial<Record<SlotId, SlotInfo>>;
  discoveries: Partial<Record<DiscoveryId, DiscoveryInfo>>;
  /** In catalog order. */
  discoveryList: DiscoveryInfo[];
  achievements: AchievementInfo[];
  /** By level, from 1. */
  levels: LevelInfo[];
  locations: LocationInfo[];
  locationById: Partial<Record<LocationId, LocationInfo>>;
  minigames: Partial<Record<string, MinigameInfo>>;
  cosmetics: CosmeticInfo[];
  cosmeticById: Partial<Record<CosmeticId, CosmeticInfo>>;
  celestials: CelestialInfo[];
  celestialById: Partial<Record<CelestialId, CelestialInfo>>;
  challenges: ChallengeInfo[];
  /** The house: rooms in order, and renovation steps in catalog order. */
  rooms: RoomInfo[];
  roomById: Partial<Record<RoomId, RoomInfo>>;
  projects: ProjectInfo[];
  projectById: Partial<Record<ProjectId, ProjectInfo>>;
  /** Furnishing: pieces and materials, in catalog order. */
  furnishings: FurnishingInfo[];
  furnishingById: Partial<Record<FurnishingId, FurnishingInfo>>;
  swatches: SwatchInfo[];
  swatchById: Partial<Record<SwatchId, SwatchInfo>>;
  /** Life in the house: bouquet recipes and keepsakes, in catalog order. */
  bouquets: BouquetInfo[];
  bouquetById: Partial<Record<BouquetId, BouquetInfo>>;
  keepsakes: KeepsakeInfo[];
  keepsakeById: Partial<Record<KeepsakeId, KeepsakeInfo>>;
};

/** Rows this version doesn't know are left out. */
function rows<T extends z.ZodType>(schema: T, data: unknown): z.output<T>[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    const parsed = schema.safeParse(row);
    return parsed.success ? [parsed.data as z.output<T>] : [];
  });
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((item) => [item.id, item]));

export function parseCatalog(data: {
  species: unknown;
  decorations: unknown;
  plots: unknown;
  slots: unknown;
  discoveries: unknown;
  achievements?: unknown;
  levels?: unknown;
  locations?: unknown;
  minigames?: unknown;
  cosmetics?: unknown;
  celestials?: unknown;
  challenges?: unknown;
  rooms?: unknown;
  projects?: unknown;
  furnishings?: unknown;
  swatches?: unknown;
  bouquets?: unknown;
  keepsakes?: unknown;
}): WorldCatalog {
  const sorted = <T extends { sort: number }>(list: T[]) => list.sort((a, b) => a.sort - b.sort);
  const species = sorted(rows(speciesRow, data.species));
  const decorations = sorted(rows(decorRow, data.decorations));
  const discoveryList = sorted(rows(discoveryRow, data.discoveries));
  const locations = sorted(rows(locationRow, data.locations));
  const cosmetics = sorted(rows(cosmeticRow, data.cosmetics));
  const celestials = sorted(rows(celestialRow, data.celestials));
  const rooms = sorted(rows(roomRow, data.rooms));
  const projects = sorted(rows(projectRow, data.projects));
  const furnishings = sorted(rows(furnishingRow, data.furnishings));
  const swatches = sorted(rows(swatchRow, data.swatches));
  const bouquets = sorted(rows(bouquetRow, data.bouquets));
  const keepsakes = sorted(rows(keepsakeRow, data.keepsakes));
  return {
    species,
    decorations,
    speciesById: byId(species),
    decorById: byId(decorations),
    plots: byId(rows(plotRow, data.plots)),
    slots: byId(rows(slotRow, data.slots)),
    discoveries: byId(discoveryList),
    discoveryList,
    achievements: sorted(rows(achievementRow, data.achievements)),
    levels: rows(levelRow, data.levels).sort((a, b) => a.level - b.level),
    locations,
    locationById: byId(locations),
    minigames: byId(rows(minigameRow, data.minigames)),
    cosmetics,
    cosmeticById: byId(cosmetics),
    celestials,
    celestialById: byId(celestials),
    challenges: rows(challengeRow, data.challenges),
    rooms,
    roomById: byId(rooms),
    projects,
    projectById: byId(projects),
    furnishings,
    furnishingById: byId(furnishings),
    swatches,
    swatchById: byId(swatches),
    bouquets,
    bouquetById: byId(bouquets),
    keepsakes,
    keepsakeById: byId(keepsakes),
  };
}

export const RARITY_ORDER: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
