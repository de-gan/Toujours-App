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
  "first-renovation",
  "handy-pair",
  "hearth-and-home",
  "room-of-our-own",
  "home-at-last",
  "homemakers",
  "florist",
  "supper-for-two",
  "little-secrets",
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
  "a-little-beginning",
  "taking-root",
  "coming-to-life",
  "flourishing",
  "a-world-of-its-own",
  "kindled",
  "evergreen",
  "little-wonders",
  "tending",
  "old-friends",
  "naturalist",
  "secrets-of-the-wood",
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
  "heartwood-lights",
  "grove-finds",
  "grove-moments",
  "grove-visitors",
] as const;
export type ChallengeId = (typeof CHALLENGE_IDS)[number];

/** The day's discoveries (migration 20261224120000_world_discoveries.sql; the Grove's daytime ones, 20261231130000). */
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
  "heart-leaf",
  "dragonfly",
  "star-chart",
  "meteorite",
] as const;
export type DiscoveryId = (typeof DISCOVERY_IDS)[number];

/** Achievements by theme (migration 20261226120000_world_progress.sql). */
export const ACHIEVEMENT_CATEGORIES = ["garden", "care", "discovery", "sky", "together", "world", "home", "heartwood"] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

/** The daily puzzles. */
export const MINIGAME_IDS = ["flower-pairs", "seed-sort"] as const;
export type MinigameId = (typeof MINIGAME_IDS)[number];

/** Cottage colours: shutters and door. */
export const COTTAGE_COLOUR_IDS = [
  "cottage-sky",
  "cottage-rose",
  "cottage-honey",
  "cottage-plum",
] as const;
export type CottageColourId = (typeof COTTAGE_COLOUR_IDS)[number];

/** The house's finishes, chosen per room (migration 20261228120000_world_house.sql). */
export const FINISH_IDS = [
  "wall-sage",
  "wall-rose",
  "wall-ochre",
  "wall-twilight",
  "wall-sprig",
  "wall-wildrose",
  "wall-stars",
  "floor-limed",
  "floor-painted",
  "floor-chequer",
  "floor-terracotta",
  "textile-rose",
  "textile-moss",
  "textile-gingham",
  "textile-midnight",
  "textile-plum",
  "window-leaded",
  "window-butterfly",
] as const;
export type FinishId = (typeof FINISH_IDS)[number];

/** Cosmetic variations, bought once with dewdrops: both kinds. */
export const COSMETIC_IDS = [...COTTAGE_COLOUR_IDS, ...FINISH_IDS] as const;
export type CosmeticId = (typeof COSMETIC_IDS)[number];
export const COSMETIC_SLOTS = ["cottage", "wall", "floor", "textile", "window"] as const;
export type CosmeticSlot = (typeof COSMETIC_SLOTS)[number];

/** The surfaces of a room a finish can be chosen for. */
export const FINISH_SLOTS = ["wall", "floor", "textile", "window"] as const;
export type FinishSlot = (typeof FINISH_SLOTS)[number];

/** The house's rooms (migration 20261228120000_world_house.sql). */
export const ROOM_IDS = ["living", "kitchen", "bedroom"] as const;
export type RoomId = (typeof ROOM_IDS)[number];

/** Where a renovation step is: a room, or the cottage outside (seen from the garden). */
export const HOUSE_AREAS = ["living", "kitchen", "bedroom", "exterior"] as const;
export type HouseArea = (typeof HOUSE_AREAS)[number];

/** What is renovated. Every room has all eight. */
export const HOUSE_CATEGORIES = ["door", "floor", "walls", "window", "lighting", "details", "fixtures", "furniture"] as const;
export type HouseCategory = (typeof HOUSE_CATEGORIES)[number];

export const PROJECT_IDS = [
  "living-door",
  "living-sheets",
  "living-lighting",
  "living-floor-1",
  "living-floor-2",
  "living-walls-1",
  "living-walls-2",
  "living-window",
  "living-armchair",
  "living-hearth-1",
  "living-hearth-2",
  "living-details",
  "exterior-chimney",
  "exterior-windows",
  "exterior-roof",
  "kitchen-door",
  "kitchen-lighting",
  "kitchen-floor-1",
  "kitchen-floor-2",
  "kitchen-walls-1",
  "kitchen-walls-2",
  "kitchen-window",
  "kitchen-table",
  "kitchen-range-1",
  "kitchen-range-2",
  "kitchen-details",
  "bedroom-door",
  "bedroom-lighting",
  "bedroom-floor-1",
  "bedroom-floor-2",
  "bedroom-walls-1",
  "bedroom-walls-2",
  "bedroom-window",
  "bedroom-bed",
  "bedroom-wardrobe",
  "bedroom-details",
] as const;
export type ProjectId = (typeof PROJECT_IDS)[number];

/** The house's furniture and decorations (world_furnishing_types). */
export const FURNISHING_IDS = [
  "settee-linen", "sofa-camelback", "sofa-chesterfield", "armchair-wingback", "armchair-cane",
  "table-coffee", "table-side", "bookshelf-tall", "cabinet-record", "lamp-floor", "rug-braided", "rug-runner",
  "lamp-sconce", "painting-meadow", "painting-still-life", "mirror-gilt", "clock-wall",
  "table-farmhouse", "table-bistro", "chair-ladderback", "chair-spindle", "dresser-painted", "cabinet-kitchen",
  "shelf-wall", "plate-rack", "rail-copper", "trolley-herbs",
  "bed-brass", "bed-carved", "bedside-table", "dresser-chest", "wardrobe-painted", "rug-sheepskin", "chest-blanket",
  "curtains-linen", "curtains-velvet",
  "vase-ceramic", "vase-bud", "candles", "books-stack", "clock-mantel", "lamp-table", "teapot", "bowl-fruit",
  "table-setting", "kettle", "canisters", "plant-trailing",
  "plant-fern", "plant-olive",
  "wreath-winter", "garland-summer", "lantern-star", "frame-butterfly", "jar-fireflies",
  "music-box", "jug-stoneware", "vase-crystal", "bowl-floating", "board-notes",
] as const;
export type FurnishingId = (typeof FURNISHING_IDS)[number];

export const FURNISHING_CATEGORIES = [
  "sofa", "armchair", "table", "shelving", "cabinet", "lamp", "rug", "art", "mirror", "clock",
  "chair", "tableware", "appliance", "bed", "dresser", "wardrobe", "curtains",
  "vase", "candles", "books", "plant", "decor", "seasonal",
] as const;
export type FurnishingCategory = (typeof FURNISHING_CATEGORIES)[number];

/** Where a piece goes: floor cells, the rug layer, wall cells, a spot on something, the window. */
export const FURNISHING_LAYERS = ["floor", "rug", "wall", "surface", "window"] as const;
export type FurnishingLayer = (typeof FURNISHING_LAYERS)[number];

/** Curated materials (world_swatches), in families. */
export const MATERIAL_FAMILIES = ["wood", "fabric", "paint", "metal", "ceramic"] as const;
export type MaterialFamily = (typeof MATERIAL_FAMILIES)[number];
export const MATERIAL_PARTS = ["primary", "secondary"] as const;
export type MaterialPart = (typeof MATERIAL_PARTS)[number];

export const SWATCH_IDS = [
  "oak", "honey-pine", "walnut", "limed-ash", "ebony",
  "oat", "rose", "moss", "cornflower", "mustard", "midnight", "plum", "starlight",
  "cream", "sage", "duck-egg", "blush", "charcoal", "twilight",
  "brass", "iron", "copper",
  "white", "celadon", "cobalt", "terracotta",
] as const;
export type SwatchId = (typeof SWATCH_IDS)[number];

/** What the page offers with a piece beyond its actions (world_furnishing_types.features). */
export const FURNISHING_FEATURES = ["music", "books", "notes"] as const;
export type FurnishingFeature = (typeof FURNISHING_FEATURES)[number];

/** How an action on a piece or a room takes its value (world_house_actions_valid). */
export const ACTION_KINDS = ["toggle", "timed", "choice", "mine"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

/** Every action key and option the catalog uses, so each has words. */
export const ACTION_KEYS = ["on", "lit", "tea", "places", "window", "mood"] as const;
export type ActionKey = (typeof ACTION_KEYS)[number];
export const ACTION_OPTIONS = ["tea", "breakfast", "supper", "bright", "warm", "cozy"] as const;
export type ActionOption = (typeof ACTION_OPTIONS)[number];
export const MOODS = ["bright", "warm", "cozy"] as const;
export type Mood = (typeof MOODS)[number];

/** Arrangements that are recipes (world_bouquets), found once each. */
export const BOUQUET_IDS = [
  "sunny-day", "garden-of-love", "tulip-rainbow", "white-garden", "hydrangea-cloud",
  "lotus-pond", "single-blue", "moonlit", "blossom-branch",
] as const;
export type BouquetId = (typeof BOUQUET_IDS)[number];

/** Small things hidden in the house (world_house_keepsakes). */
export const KEEPSAKE_IDS = ["carved-initials", "mouse-hole", "old-letters", "pressed-flower"] as const;
export type KeepsakeId = (typeof KEEPSAKE_IDS)[number];

/** The music corner's library: original tunes, played in the browser (house/music.ts). */
export const TRACK_IDS = ["meadow-morning", "lantern-waltz", "rain-on-the-thatch", "starlit-lullaby"] as const;
export type TrackId = (typeof TRACK_IDS)[number];

/** The books on the shelf, each a view of what the two of you have collected. */
export const BOOK_IDS = ["herbarium", "field-notes", "star-atlas", "house-journal", "bouquets"] as const;
export type BookId = (typeof BOOK_IDS)[number];

export const WEATHER = ["clear", "rain"] as const;
export type Weather = (typeof WEATHER)[number];

/** Why dewdrops came or went (world_ledger.reason). */
export const LEDGER_REASONS = ["starter", "daily", "bloom", "achievement", "challenge", "purchase", "seed", "level", "renovation", "house", "heartwood"] as const;
export type LedgerReason = (typeof LEDGER_REASONS)[number];

/** What may cross the sky on a given day (migration 20261225120000_world_sky.sql). */
export const CELESTIAL_IDS = ["comet", "meteor-shower", "moon-halo", "nebula", "aurora", "lost-star"] as const;
export type CelestialId = (typeof CELESTIAL_IDS)[number];

/** Where in the Meadow a discovery can be (drawn by scene/meadow.ts). */
export const SPOT_IDS = ["sky", "roof", "hill", "grass", "reeds", "fence"] as const;
export type SpotId = (typeof SPOT_IDS)[number];

export const RARITIES = ["common", "uncommon", "rare", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];

/** The day's activities; `grove` is the Grove's own find, once the Heartwood is open. */
export const DAILY_ACTIVITIES = ["water", "care", "discovery", "challenge", "grove"] as const;
export type DailyActivity = (typeof DAILY_ACTIVITIES)[number];

export const PHASES = ["day", "evening", "night"] as const;
export type Phase = (typeof PHASES)[number];

export const STAR_STYLES = ["ordinary", "binary", "nova", "comet", "crowned", "moon", "bloom", "aurora", "heartwood"] as const;
export type StarStyle = (typeof STAR_STYLES)[number];
/** The looks a special star may take (never "ordinary"). */
/** The looks a special star can be given. The heartwood look is only its own star's (stage 5). */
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
  "room_opened",
  "renovation_started",
  "renovated",
  "room_restored",
  "house_finished",
  "fire_lit",
  "furnishing_bought",
  "house_arranged",
  "flowers_arranged",
  "bouquet_found",
  "note_left",
  "tea_made",
  "table_set",
  "keepsake_found",
  "heartwood_opened",
  "heartwood_lit",
  "heartwood_milestone",
  "heartwood_stage",
  "grove_moment",
  "grove_secret",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** Growth stages: 0 seedling … 3 special (some species stop at mature). */
export const STAGES = ["seedling", "growing", "mature", "special"] as const;
export type Stage = (typeof STAGES)[number];

/**
 * The Heartwood (migration 20261231120000_world_heartwood.sql): its five
 * stages, the smaller permanent changes within them (the scene draws each
 * under its id), and what feeds its growth (for the history of who helped).
 */
export const HEARTWOOD_STAGES = [1, 2, 3, 4, 5] as const;
export type HeartwoodStage = (typeof HEARTWOOD_STAGES)[number];

export const HEARTWOOD_MILESTONE_IDS = [
  "first-leaves",
  "glowing-stone",
  "grass-tufts",
  "wild-violets",
  "second-branch",
  "sturdy-trunk",
  "root-flowers",
  "first-visitors",
  "moss-carpet",
  "reaching-branches",
  "little-pond",
  "mushroom-ring",
  "nesting-birds",
  "night-glow",
  "reed-bank",
  "full-canopy",
  "fireflies",
  "rare-blooms",
  "stone-bench",
  "hanging-lanterns",
  "golden-crown",
  "branch-hollows",
  "rare-visitors",
  "starlit-roots",
  "heart-of-the-wood",
  "wishing-ribbons",
  "cottage-lanterns",
  "moonflowers",
  "star-blossoms",
  "rose-arbour",
] as const;
export type HeartwoodMilestoneId = (typeof HEARTWOOD_MILESTONE_IDS)[number];

/**
 * Each milestone's stage, as in world_heartwood_milestones (the unit tests
 * check it). The first of each stage arrives with the stage; the last five
 * are the special ones, which wait for achievements.
 */
export const HEARTWOOD_MILESTONE_STAGE: Record<HeartwoodMilestoneId, HeartwoodStage> = {
  "first-leaves": 1, "glowing-stone": 1, "grass-tufts": 1, "wild-violets": 1, "second-branch": 1,
  "sturdy-trunk": 2, "root-flowers": 2, "first-visitors": 2, "moss-carpet": 2, "reaching-branches": 2,
  "little-pond": 3, "mushroom-ring": 3, "nesting-birds": 3, "night-glow": 3, "reed-bank": 3,
  "full-canopy": 4, fireflies: 4, "rare-blooms": 4, "stone-bench": 4, "hanging-lanterns": 4,
  "golden-crown": 5, "branch-hollows": 5, "rare-visitors": 5, "starlit-roots": 5, "heart-of-the-wood": 5,
  "wishing-ribbons": 2, "cottage-lanterns": 2, moonflowers: 3, "star-blossoms": 3, "rose-arbour": 4,
};
export const HEARTWOOD_SPECIAL_MILESTONES: readonly HeartwoodMilestoneId[] = HEARTWOOD_MILESTONE_IDS.slice(25);

export const HEARTWOOD_SOURCE_IDS = [
  "light",
  "grove-find",
  "water",
  "dew",
  "discovery",
  "puzzle",
  "planting",
  "bloom",
  "sky-visitor",
  "achievement",
  "level",
  "room",
  "challenge",
  "moment",
  "secret",
] as const;
export type HeartwoodSourceId = (typeof HEARTWOOD_SOURCE_IDS)[number];

/** Where the Grove's daily find can be (the Grove's discoveries' spots). */
export const GROVE_SPOT_IDS = ["roots", "stump", "stream"] as const;
export type GroveSpotId = (typeof GROVE_SPOT_IDS)[number];

/**
 * The Grove's moments, visitors and secrets (migration
 * 20261231150000_world_grove_moments.sql). A visitor is a moment whose id is
 * a creature's. Each is drawn at one of the places below.
 */
export const GROVE_MOMENT_IDS = [
  "glowing-dew",
  "new-leaf",
  "new-bud",
  "violet-bud",
  "root-flower-bud",
  "moss-sprout",
  "mushroom-cap",
  "reed-shoot",
  "rare-bloom-bud",
] as const;
export type GroveMomentId = (typeof GROVE_MOMENT_IDS)[number];

export const GROVE_MOMENT_KINDS = ["dew", "bloom", "sprig", "visitor"] as const;
export type GroveMomentKind = (typeof GROVE_MOMENT_KINDS)[number];

export const GROVE_CREATURE_IDS = ["butterfly", "rabbit", "squirrel", "wren", "frog", "songbird", "owl", "firefly", "moth", "stag"] as const;
export type GroveCreatureId = (typeof GROVE_CREATURE_IDS)[number];

export const GROVE_SECRET_IDS = ["stone-constellation", "nest-feather", "moonflower-open", "hollow-acorn"] as const;
export type GroveSecretId = (typeof GROVE_SECRET_IDS)[number];

/** Every place a moment, visitor or secret can be in the Grove. */
export const GROVE_PLACE_IDS = [
  "ferns",
  "grass",
  "roots",
  "low-branch",
  "high-branch",
  "violets",
  "root-flowers",
  "moss",
  "mushrooms",
  "reeds",
  "rare-blooms",
  "glade",
  "pond",
  "pond-edge",
  "nest",
  "nest-rim",
  "crown",
  "moonflowers",
  "clearing",
  "stone",
  "hollow",
] as const;
export type GrovePlaceId = (typeof GROVE_PLACE_IDS)[number];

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
  /** Pieces in one room's saved arrangement. */
  roomPieces: 120,
  /** A note on the board, and how many each of you may pin. */
  note: 140,
  notesEach: 6,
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
  "already_done",
  "full",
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
export const isGroveMomentId = (value: unknown): value is GroveMomentId => includes(GROVE_MOMENT_IDS, value);
export const isGroveCreatureId = (value: unknown): value is GroveCreatureId => includes(GROVE_CREATURE_IDS, value);
export const isGroveSecretId = (value: unknown): value is GroveSecretId => includes(GROVE_SECRET_IDS, value);
export const isFinishId = (value: unknown): value is FinishId => includes(FINISH_IDS, value);
export const isCottageColourId = (value: unknown): value is CottageColourId => includes(COTTAGE_COLOUR_IDS, value);
export const isCosmeticId = (value: unknown): value is CosmeticId => includes(COSMETIC_IDS, value);
export const isCelestialId = (value: unknown): value is CelestialId => includes(CELESTIAL_IDS, value);
export const isRoomId = (value: unknown): value is RoomId => includes(ROOM_IDS, value);
export const isProjectId = (value: unknown): value is ProjectId => includes(PROJECT_IDS, value);
export const isFurnishingId = (value: unknown): value is FurnishingId => includes(FURNISHING_IDS, value);
export const isSwatchId = (value: unknown): value is SwatchId => includes(SWATCH_IDS, value);
export const isWorldRefusal = (value: unknown): value is WorldRefusal => includes(WORLD_ERRORS, value);
export const isSpeciesList = (value: unknown): value is SpeciesId[] => Array.isArray(value) && value.every(isSpeciesId);
export const isBouquetId = (value: unknown): value is BouquetId => includes(BOUQUET_IDS, value);
export const isHeartwoodMilestoneId = (value: unknown): value is HeartwoodMilestoneId => includes(HEARTWOOD_MILESTONE_IDS, value);
export const isKeepsakeId = (value: unknown): value is KeepsakeId => includes(KEEPSAKE_IDS, value);
