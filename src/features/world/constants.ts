/**
 * Our Little World: the ids the app knows, mirrored from the database
 * catalog (migration 20261223120000_world_foundation.sql). The database
 * holds the rules (prices, growth, rewards, unlocks); these lists only let
 * the app name, draw and type what the database sends. Anything the
 * database sends that isn't listed here is skipped, never an error.
 *
 * tests/unit/world-catalog.test.mjs checks that every list matches the
 * migration and that both dictionaries name every id.
 *
 * No imports: the unit tests load this file directly with Node.
 */

export const LOCATION_IDS = ["meadow", "grove", "sanctuary"] as const;
export type LocationId = (typeof LOCATION_IDS)[number];

export const PLOT_IDS = [
  "meadow-bed-1",
  "meadow-bed-2",
  "meadow-bed-3",
  "meadow-pond",
  "meadow-orchard",
  "meadow-bed-4",
] as const;
export type PlotId = (typeof PLOT_IDS)[number];

export const SLOT_IDS = [
  "meadow-porch",
  "meadow-path-1",
  "meadow-path-2",
  "meadow-gate",
  "meadow-lawn-1",
  "meadow-lawn-2",
  "meadow-oak",
  "meadow-fence-line",
  "meadow-pond-edge",
  "meadow-pond-water",
  "meadow-corner",
  "meadow-centre",
] as const;
export type SlotId = (typeof SLOT_IDS)[number];

export const SPECIES_IDS = [
  "tulip-red",
  "tulip-pink",
  "tulip-yellow",
  "tulip-white",
  "tulip-purple",
  "daisy",
  "lavender",
  "sunflower",
  "hydrangea",
  "rose-white",
  "rose-blue",
  "lotus-white",
  "lotus-pink",
  "camellia",
  "cherry-tree",
] as const;
export type SpeciesId = (typeof SPECIES_IDS)[number];

export const DECOR_IDS = [
  "bench-garden",
  "bench-carved",
  "swing-oak",
  "lantern-brass",
  "lantern-paper",
  "fountain-stone",
  "arch-roses",
  "stones-mossy",
  "birdhouse-cottage",
  "statue-hare",
  "fence-picket",
  "pond-lilypads",
  "pond-footbridge",
  "table-bistro",
  "chair-wicker",
] as const;
export type DecorId = (typeof DECOR_IDS)[number];

export const ACHIEVEMENT_IDS = [
  "first-sprout",
  "green-thumbs",
  "first-watering",
  "devoted-gardeners",
  "first-bloom",
  "blooming-five",
  "three-varieties",
  "florilegium",
  "dew-gatherers",
  "first-decoration",
  "first-challenge",
  "level-3",
  "level-5",
  "level-9",
  "first-constellation",
  "grove-wanderer",
  "first-discovery",
  "curious-minds",
  "bigger-garden",
  "first-rare",
  "new-horizons",
  "star-patterns",
  "sky-watchers",
  "rose-collector",
  "master-of-the-meadow",
  "garden-enthusiast",
  "celestial-gardener",
  "night-explorer",
  "puzzle-lovers",
  "weekly-explorer",
] as const;
export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];

export const CHALLENGE_IDS = [
  "water-together",
  "new-seeds",
  "blossoms",
  "gather-dew",
  "daily-rhythm",
  "little-finds",
  "puzzle-week",
] as const;
export type ChallengeId = (typeof CHALLENGE_IDS)[number];

/** The day's discoveries (migration 20261224120000_world_discoveries.sql). */
export const DISCOVERY_IDS = [
  "four-leaf-clover",
  "robin-feather",
  "snail-shell",
  "blue-butterfly",
  "golden-acorn",
  "message-bottle",
  "rare-seed",
  "shooting-star",
  "moon-moth",
  "fairy-ring",
  "glow-mushroom",
  "firefly-jar",
  "moonstone",
  "star-chart",
  "meteorite",
] as const;
export type DiscoveryId = (typeof DISCOVERY_IDS)[number];

/** Achievements by theme (migration 20261226120000_world_progress.sql). */
export const ACHIEVEMENT_CATEGORIES = ["garden", "care", "discovery", "sky", "together", "world"] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

/** The daily puzzles. */
export const MINIGAME_IDS = ["flower-pairs", "seed-sort"] as const;
export type MinigameId = (typeof MINIGAME_IDS)[number];

/** Cosmetic variations, bought once with dewdrops. */
export const COSMETIC_IDS = ["cottage-sky", "cottage-rose", "cottage-honey", "cottage-plum"] as const;
export type CosmeticId = (typeof COSMETIC_IDS)[number];
export const COSMETIC_SLOTS = ["cottage"] as const;
export type CosmeticSlot = (typeof COSMETIC_SLOTS)[number];

export const WEATHER = ["clear", "rain"] as const;
export type Weather = (typeof WEATHER)[number];

/** Why dewdrops came or went (world_ledger.reason). */
export const LEDGER_REASONS = ["starter", "daily", "bloom", "achievement", "challenge", "purchase", "seed", "level"] as const;
export type LedgerReason = (typeof LEDGER_REASONS)[number];

/** What may cross the sky on a given day (migration 20261225120000_world_sky.sql). */
export const CELESTIAL_IDS = ["comet", "meteor-shower", "moon-halo", "nebula", "aurora", "lost-star"] as const;
export type CelestialId = (typeof CELESTIAL_IDS)[number];

/** Where in the Meadow a discovery can be (drawn by scene/meadow.ts). */
export const SPOT_IDS = ["sky", "roof", "hill", "grass", "reeds", "fence"] as const;
export type SpotId = (typeof SPOT_IDS)[number];

export const RARITIES = ["common", "uncommon", "rare", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];

export const DAILY_ACTIVITIES = ["water", "care", "discovery", "challenge"] as const;
export type DailyActivity = (typeof DAILY_ACTIVITIES)[number];

export const PHASES = ["day", "evening", "night"] as const;
export type Phase = (typeof PHASES)[number];

export const STAR_STYLES = ["ordinary", "binary", "nova", "comet", "crowned", "moon", "bloom", "aurora"] as const;
export type StarStyle = (typeof STAR_STYLES)[number];
/** The looks a special star may take (never "ordinary"). */
export const SPECIAL_STYLES = ["binary", "nova", "comet", "crowned", "moon", "bloom", "aurora"] as const;
export type SpecialStyle = (typeof SPECIAL_STYLES)[number];

/** What a special star stands for, if you say. */
export const STAR_CATEGORIES = ["milestone", "memory", "adventure", "home", "promise", "celebration"] as const;
export type StarCategory = (typeof STAR_CATEGORIES)[number];

/** A constellation's line colour. */
export const CONSTELLATION_HUES = ["gold", "silver", "rose", "dawn", "sea"] as const;
export type ConstellationHue = (typeof CONSTELLATION_HUES)[number];

export const STAR_SOURCES = ["origin", "achievement", "challenge", "celestial"] as const;
export type StarSource = (typeof STAR_SOURCES)[number];

export const EVENT_KINDS = [
  "world_created",
  "planted",
  "watered",
  "bloomed",
  "flourished",
  "moved",
  "removed",
  "dew_collected",
  "purchased",
  "arranged",
  "level_up",
  "achievement",
  "star_earned",
  "star_updated",
  "sky_saved",
  "challenge_completed",
  "discovered",
  "celestial_found",
  "constellation_updated",
  "puzzle_solved",
  "cosmetic_bought",
  "cosmetic_used",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** Growth stages: 0 seedling … 3 special (some species stop at mature). */
export const STAGES = ["seedling", "growing", "mature", "special"] as const;
export type Stage = (typeof STAGES)[number];

/** The sky's coordinate space (database checks 0–10,000 on both axes). */
export const SKY_SIZE = 10_000;

/** Limits the database enforces, repeated so forms can say so first. */
export const LIMITS = {
  starTitle: 80,
  starDescription: 600,
  starMessage: 280,
  constellationName: 60,
  constellationDescription: 600,
  constellations: 40,
  linksPerConstellation: 60,
  arrangeChanges: 100,
  historyPage: 30,
} as const;

/** Refusals the world functions raise (`world:<code>`), each with a message in the dictionaries. */
export const WORLD_ERRORS = [
  "not_member",
  "not_found",
  "locked",
  "invalid_slot",
  "not_eligible",
  "slot_taken",
  "insufficient_funds",
  "already_watered",
  "already_claimed",
  "conflict",
  "invalid_input",
  "wrong_answer",
  "already_owned",
] as const;
export type WorldRefusal = (typeof WORLD_ERRORS)[number];

const includes = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

export const isSpeciesId = (value: unknown): value is SpeciesId => includes(SPECIES_IDS, value);
export const isDecorId = (value: unknown): value is DecorId => includes(DECOR_IDS, value);
export const isPlotId = (value: unknown): value is PlotId => includes(PLOT_IDS, value);
export const isSlotId = (value: unknown): value is SlotId => includes(SLOT_IDS, value);
export const isLocationId = (value: unknown): value is LocationId => includes(LOCATION_IDS, value);
export const isAchievementId = (value: unknown): value is AchievementId => includes(ACHIEVEMENT_IDS, value);
export const isChallengeId = (value: unknown): value is ChallengeId => includes(CHALLENGE_IDS, value);
export const isDiscoveryId = (value: unknown): value is DiscoveryId => includes(DISCOVERY_IDS, value);
export const isSpotId = (value: unknown): value is SpotId => includes(SPOT_IDS, value);
export const isMinigameId = (value: unknown): value is MinigameId => includes(MINIGAME_IDS, value);
export const isCosmeticId = (value: unknown): value is CosmeticId => includes(COSMETIC_IDS, value);
export const isCelestialId = (value: unknown): value is CelestialId => includes(CELESTIAL_IDS, value);
export const isWorldRefusal = (value: unknown): value is WorldRefusal => includes(WORLD_ERRORS, value);
