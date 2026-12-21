/**
 * A sample world for the design pages: every bed planted at mixed stages,
 * every decoration spot filled with something that belongs there, so the
 * whole Meadow can be reviewed at once. Never saved anywhere: the garden
 * shows it in preview mode. Development only (the page 404s in production).
 */
import type { DecorId, DiscoveryId, Phase, PlotId, SlotId, SpeciesId, SpotId } from "@/features/world/constants";
import { worldStateSchema, type WorldState } from "@/features/world/model";

const PLANTED: Record<PlotId, [SpeciesId, number][]> = {
  "meadow-bed-1": [["tulip-red", 3], ["tulip-pink", 2], ["tulip-yellow", 2], ["tulip-white", 1], ["tulip-purple", 2]],
  "meadow-bed-2": [["rose-white", 3], ["rose-blue", 2], ["lavender", 2], ["daisy", 2], ["sunflower", 2]],
  "meadow-bed-3": [["hydrangea", 2], ["tulip-red", 1], ["daisy", 0], ["sunflower", 2]],
  "meadow-pond": [["lotus-white", 3], ["lotus-pink", 2], ["lotus-white", 1]],
  "meadow-orchard": [["cherry-tree", 3], ["camellia", 2]],
  "meadow-bed-4": [["rose-white", 2], ["tulip-purple", 2], ["lavender", 2], ["hydrangea", 1]],
};

const PLACED: Record<SlotId, DecorId> = {
  "meadow-porch": "bench-garden",
  "meadow-path-1": "stones-mossy",
  "meadow-path-2": "lantern-brass",
  "meadow-gate": "arch-roses",
  "meadow-lawn-1": "bench-carved",
  "meadow-lawn-2": "chair-wicker",
  "meadow-oak": "swing-oak",
  "meadow-fence-line": "fence-picket",
  "meadow-pond-edge": "pond-footbridge",
  "meadow-pond-water": "pond-lilypads",
  "meadow-corner": "birdhouse-cottage",
  "meadow-centre": "fountain-stone",
};

const ME = "00000000-0000-4000-8000-000000000001";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export type SampleOptions = {
  phase: Phase;
  rain: boolean;
  /** A starting garden (two seedlings, one bench) instead of a full one. */
  starter: boolean;
  find: { id: DiscoveryId; spot: SpotId } | null;
};

export function sampleWorld({ phase, rain, starter, find }: SampleOptions): WorldState {
  const now = "2026-12-19T12:00:00.000Z";
  const later = "2099-01-01T00:00:00.000Z";
  let n = 10;
  const plants = (Object.entries(PLANTED) as [PlotId, [SpeciesId, number][]][]).flatMap(([plot, list]) =>
    list
      .filter((_, slot) => !starter || (plot === "meadow-bed-1" && slot < 2))
      .map(([species, stage], slot) => ({
        id: uuid(n++),
        plot_id: plot,
        slot,
        species_id: species,
        planted_by: ME,
        planted_at: now,
        care: 0,
        effective_care: 0,
        stage: starter ? 0 : stage,
        stage_at: now,
        watered_today: slot % 2 === 0,
        watered_by: ME,
        next: null,
      })),
  );
  const decorations = (Object.entries(PLACED) as [SlotId, DecorId][])
    .filter(([slot]) => !starter || slot === "meadow-porch")
    .map(([slot, decor]) => ({
      id: uuid(n++),
      decor_id: decor,
      slot_id: slot,
      acquired_by: ME,
      acquired_at: now,
      placed_by: ME,
      placed_at: now,
    }));

  return worldStateSchema.parse({
    world: { level: starter ? 1 : 6, xp: starter ? 0 : 1700, dewdrops: 240, version: 1, arrangement_version: 1, sky_version: 1, level_xp: starter ? 0 : 1500, next_level_xp: starter ? 100 : 2100, created_at: now, cosmetics: {} },
    time: {
      timezone: "Europe/Paris",
      today: "2026-12-19",
      next_day_at: later,
      week_start: "2026-12-14",
      week_ends_at: later,
      phase,
      next_phase_at: later,
      weather: { kind: rain ? "rain" : "clear", next_at: later },
    },
    today: {
      activities: [],
      dew_available: 12,
      discovery: find ? { id: find.id, spot: find.spot, phases: ["day", "evening", "night"], found: false, found_by: null, found_at: null } : null,
      celestial: null,
      minigame: null,
    },
    week: null,
    unlocked: {
      locations: ["meadow"],
      plots: starter ? ["meadow-bed-1", "meadow-bed-2"] : Object.keys(PLANTED),
      slots: starter ? ["meadow-porch", "meadow-path-1", "meadow-path-2", "meadow-gate", "meadow-lawn-1", "meadow-lawn-2", "meadow-oak", "meadow-fence-line"] : Object.keys(PLACED),
      species: [],
      decorations: [],
    },
    plants,
    decorations,
    inventory: [],
    counters: {},
    achievements: [],
    collection: [],
    stars: [],
    constellations: [],
    links: [],
    events: [],
    cosmetics_owned: [],
  });
}

export const SAMPLE_ME = ME;
