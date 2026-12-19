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
  PLOT_IDS,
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
  type Rarity,
  type SlotId,
  type SpeciesId,
} from "./constants";

const requirement = z
  .object({ level: z.number().int().positive().optional(), achievements: z.array(z.string()).optional() })
  .catch({});

export type Requirement = { level?: number; achievements?: AchievementId[] | string[] };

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
}): WorldCatalog {
  const sorted = <T extends { sort: number }>(list: T[]) => list.sort((a, b) => a.sort - b.sort);
  const species = sorted(rows(speciesRow, data.species));
  const decorations = sorted(rows(decorRow, data.decorations));
  const discoveryList = sorted(rows(discoveryRow, data.discoveries));
  const locations = sorted(rows(locationRow, data.locations));
  const cosmetics = sorted(rows(cosmeticRow, data.cosmetics));
  const celestials = sorted(rows(celestialRow, data.celestials));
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
  };
}

export const RARITY_ORDER: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
